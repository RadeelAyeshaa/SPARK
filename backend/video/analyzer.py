"""
SPARK – Module 7: Video analysis.

One pass over the uploaded video (sampled at 15 fps):
  1. YOLO11-Pose (deep CNN, COCO keypoints) finds the child and 17 body/face keypoints.
  2. Eye contact     – head orientation from the face keypoints: is the child facing the camera
                       (where the parent is) in each frame?
  3. Response to name– the app records when the parent called the child's name; we measure the
                       seconds until the child turns to face the camera (within 5 s).
  4. Expressions     – face crop -> expression CNN (FER-2013, 7 emotions) at ~5 fps.
  5. Repetitive movements – 2 s windows of keypoints -> stimming classifier trained on the
                       SSBD dataset (module_07_video/train_stimming.py).
"""
from __future__ import annotations

import logging
import time
from pathlib import Path

import joblib
import numpy as np

from .expression import EMOTIONS, face_box_from_keypoints, load_expression_model, predict_expressions
from .pose_features import (CLASS_LABELS, FPS, LEAR, LEYE, NOSE, REAR, REYE, VideoEmbedder,
                            child_crop, iter_frames, predict_windows, select_person)

logger = logging.getLogger(__name__)
MODELS = Path(__file__).resolve().parent / "models"
POSE_WEIGHTS = MODELS / "yolo11n-pose.pt"
STIM_MODEL = MODELS / "stimming_model.joblib"
VIDEO_NET = MODELS / "r2plus1d_18.pth"

MAX_SECONDS = 330            # analyse at most 5.5 minutes
NAME_WINDOW = 5.0            # seconds allowed to respond to name
EXPRESSION_EVERY = 3         # run the expression CNN on every 3rd analysed frame (~5 fps)
STIM_MIN_PROB = 0.6          # window probability needed to count as a repetitive movement
STIM_MIN_WINDOWS = 2         # at least 2 overlapping windows (~2.5 s) per episode
STIM_FLAG_MIN_PCT = 3.0      # below 3 % of the video (or under 5 s) -> no flag
STIM_FREQUENT_PCT = 10.0     # above 10 % of the video -> "frequent"
# Ensemble speed-up (cascade): VideoMAE only runs on clips where the cheap pose Random Forest
# gives some behaviour >= CASCADE_MIN. For the other clips the ensemble average can be at most
# (CASCADE_MIN + 1) / 2 = 0.6 for any behaviour, which never passes STIM_MIN_PROB, so skipping
# them cannot change the detected episodes. Keep CASCADE_MIN <= 2 * STIM_MIN_PROB - 1.
CASCADE_MIN = 2 * STIM_MIN_PROB - 1

DISCLAIMER = ("Video observations are a screening aid only and do not provide a diagnosis. "
              "Recording conditions (light, angle, distance) affect the measurements.")


def facing_camera(kp: np.ndarray, min_conf: float = 0.5) -> bool | None:
    """True if the head points towards the camera, False if turned away, None if no face info.
    Yaw: the nose sits between the eyes when facing the camera and moves towards one eye
    (and one ear disappears) when the head turns."""
    nose, le, re = kp[NOSE], kp[LEYE], kp[REYE]
    if nose[2] < min_conf and le[2] < min_conf and re[2] < min_conf:
        return None                                 # no face visible (e.g. back to camera)
    if min(nose[2], le[2], re[2]) < min_conf:
        return False                                # face partly visible -> turned away
    eye_d = np.hypot(*(le[:2] - re[:2]))
    if eye_d < 3:
        return False
    mid_x = (le[0] + re[0]) / 2
    yaw = abs(nose[0] - mid_x) / eye_d              # 0 = straight, ~0.5+ = clearly turned
    drop = (nose[1] - (le[1] + re[1]) / 2) / eye_d  # nose below the eyes; small/negative = head up/down
    ears = (kp[LEAR][2] >= 0.3) + (kp[REAR][2] >= 0.3)
    limit = 0.32 if ears == 2 else 0.22
    return bool(yaw < limit and -0.2 < drop < 1.6)


class VideoAnalyzer:
    def __init__(self):
        from ultralytics import YOLO           # imported here so the API starts fast
        # Faster on Intel CPUs: an OpenVINO export of the same pose model, if it has been made with
        #   yolo export model=video/models/yolo11n-pose.pt format=openvino imgsz=480
        fast = MODELS / "yolo11n-pose_openvino_model"
        if fast.exists():
            try:
                self.pose = YOLO(str(fast), task="pose")
                print("[video] YOLO pose: OpenVINO")
            except Exception as e:
                logger.warning("OpenVINO pose model could not be loaded (%s); using PyTorch.", e)
                self.pose = YOLO(str(POSE_WEIGHTS))
        else:
            self.pose = YOLO(str(POSE_WEIGHTS))
        self.expr = load_expression_model()
        self.stim = None
        if STIM_MODEL.exists():
            try:
                self.stim = joblib.load(STIM_MODEL)
            except Exception as e:
                logger.warning("Stimming model could not be loaded: %s", e)
        else:
            logger.warning("No stimming model yet – run module_07_video/train_stimming.py")
        self.embedder = None
        self.vmae = None
        if self.stim and self.stim.get("type") == "videomae":
            try:
                from .videomae_stim import VideoMAEStim
                self.vmae = VideoMAEStim(MODELS / self.stim["model_dir"])
                print(f"[video] VideoMAE loaded on {self.vmae.device}")
            except Exception as e:
                logger.warning("VideoMAE model could not be loaded (%s); repetitive-movement "
                               "detection is switched off.", e)
                self.stim = None
        elif self.stim and self.stim.get("feature_set") in ("video", "fusion"):
            try:
                self.embedder = VideoEmbedder(VIDEO_NET, pretrained=True)
            except Exception as e:   # e.g. weights not downloaded and no internet
                logger.warning("Video network could not be loaded (%s); repetitive-movement "
                               "detection is switched off.", e)
                self.stim = None
                self._stim_info = {}
        self.age = None
        try:
            from .age_check import AgeChecker
            self.age = AgeChecker()
            print("[video] Age check loaded")
        except Exception as e:
            logger.warning("Age check could not be loaded (%s); adult videos will not be rejected.", e)

    # ------------------------------------------------------------------ main

    # ------------------------------------------------------------------ main
    def analyze(self, video_path: str, name_calls: list[float] | None = None) -> dict:
        t0 = time.time()
        timing = {}
        name_calls = sorted(float(t) for t in (name_calls or []) if t is not None and t >= 0)

        times, kps, facing = [], [], []
        expr_times, faces = [], []
        crops = [] if self.embedder is not None else None
        kept = {} if self.vmae is not None else None      # 224x224 crops for VideoMAE
        prev = None
        for i, (t, frame) in enumerate(iter_frames(video_path, FPS, max_seconds=MAX_SECONDS)):
            res = self.pose.predict(frame, imgsz=480, verbose=False)[0]
            kp, box = select_person(res, prev)
            if kp is None:
                kp = np.zeros((17, 3), dtype=np.float32)
                facing.append(None)
            else:
                prev = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])
                facing.append(facing_camera(kp))
                if i % EXPRESSION_EVERY == 0:
                    fb = face_box_from_keypoints(kp, frame.shape)
                    if fb is not None and facing[-1]:
                        x0, y0, x1, y1 = fb
                        faces.append(frame[y0:y1, x0:x1].copy())
                        expr_times.append(t)
            times.append(t)
            kps.append(kp.astype(np.float32))
            if crops is not None:
                crops.append(child_crop(frame, kp if kp[:, 2].max() > 0 else None))
            if kept is not None and i % self.stim["frame_step"] == 0:
                kept[i] = child_crop(frame, kp if kp[:, 2].max() > 0 else None, size=self.stim["crop"])
        timing["pose_tracking"] = round(time.time() - t0, 1)

        if len(times) < FPS * 3:
            raise ValueError("The video is too short or could not be read (need at least a few seconds).")

        times = np.array(times)
        kps = np.stack(kps)
        detected = np.array([f is not None or k[:, 2].max() > 0.3 for f, k in zip(facing, kps)])
        duration = float(times[-1] - times[0])

        relevance = self._relevance(kps, detected, face_seen=np.array([f is not None for f in facing]))
        if relevance["relevant"] and self.age is not None:
            age = self.age.check(faces, kps, facing)
            relevance["age_check"] = age
            if age["is_child"] is False:
                relevance.update(relevant=False, reason="not_a_child", message=age["message"]) 
        if not relevance["relevant"]:
            return {
                "relevant": False,
                "relevance": relevance,
                "summary": {"level": "Not a suitable video", "color": "gray", "concern_count": 0,
                            "flags": []},
                "quality": {"duration_seconds": round(duration, 1), "frames_analysed": int(len(times)),
                            "child_visible_percent": round(100 * float(detected.mean()), 1),
                            "notes": [], "processing_seconds": round(time.time() - t0, 1),
                            "timing_seconds": timing},
                "disclaimer": DISCLAIMER,
            }

        eye = self._eye_contact(times, facing, detected)
        name = self._name_response(times, facing, detected, name_calls)
        t1 = time.time()
        expr = self._expressions(expr_times, predict_expressions(self.expr, faces))
        timing["expressions"] = round(time.time() - t1, 1)
        t1 = time.time()
        stim = self._repetitive(times, kps, None if crops is None else np.stack(crops), kept)
        if stim.get("measured"):
            stim["percent_of_video"] = round(100 * stim.get("total_seconds", 0) / max(duration, 1e-6), 1)
        timing["repetitive_movements"] = round(time.time() - t1, 1)
        timing.update(self._stim_info)
        print(f"[video] analysed {duration:.0f} s of video in {time.time() - t0:.0f} s  {timing}")

        quality_notes = []
        if detected.mean() < 0.6:
            quality_notes.append("Your child was not visible for much of the video. Keep the "
                                 "whole child in the frame.")
        if eye["face_visible_percent"] < 40:
            quality_notes.append("Your child's face was rarely visible. Film from the front, "
                                 "at your child's eye level.")
        if duration < 60:
            quality_notes.append("The video is short; 2–5 minutes gives more reliable results.")

        flags = self._flags(eye, name, expr, stim)
        level = ("No concerns observed" if not flags else
                 "Some concerns observed" if len(flags) == 1 else "Several concerns observed")
        color = "green" if not flags else ("yellow" if len(flags) == 1 else "red")
        if detected.mean() < 0.4 or eye["face_visible_percent"] < 20:
            # too little of the child was seen to judge anything
            level, color = "Video not clear enough – please record again", "yellow"
            flags = [f for f in flags if f["area"] == "repetitive_movements"]

        return {
            "relevant": True,
            "relevance": relevance,
            "summary": {"level": level, "color": color, "concern_count": len(flags),
                        "flags": flags},
            "eye_contact": eye,
            "name_response": name,
            "expressions": expr,
            "repetitive_movements": stim,
            "quality": {
                "duration_seconds": round(duration, 1),
                "frames_analysed": int(len(times)),
                "child_visible_percent": round(100 * float(detected.mean()), 1),
                "notes": quality_notes,
                "processing_seconds": round(time.time() - t0, 1),
                "timing_seconds": timing,
            },
            "models": {
                "pose": "YOLO11n-Pose (Ultralytics, COCO keypoints)",
                "expression": "FER-2013 expression CNN (7 emotions)",
                "repetitive_movements": (self.stim or {}).get("model_name", "not trained yet"),
            },
            "disclaimer": DISCLAIMER,
        }

    # ------------------------------------------------------------------ parts
    @staticmethod
    def _relevance(kps, detected, face_seen):
        """Reject videos that are unrelated or unusable before any analysis is shown.
        A person is 'usable' in a frame when YOLO finds at least 5 confident keypoints including
        the shoulders (needed for every measure)."""
        conf = kps[:, :, 2]
        usable = (conf >= 0.5).sum(axis=1) >= 5
        usable &= conf[:, [5, 6]].min(axis=1) >= 0.3
        found, usable_pct, face_pct = detected.mean(), usable.mean(), face_seen.mean()
        info = {"person_found_percent": round(100 * float(found), 1),
                "usable_frames_percent": round(100 * float(usable_pct), 1),
                "face_seen_percent": round(100 * float(face_pct), 1)}
        if found < 0.2:
            return {"relevant": False, "reason": "no_person",
                    "message": "We couldn't find a child in this video. Please upload a video of "
                               "your child playing, filmed from the front.", **info}
        if usable_pct < 0.3:
            return {"relevant": False, "reason": "not_usable",
                    "message": "A person appears in this video, but they are too small, too far "
                               "away or only partly in the picture to analyse. Please record your "
                               "child from 1–2 metres away with their upper body in the picture.", **info}
        if face_pct < 0.1:
            return {"relevant": False, "reason": "no_face",
                    "message": "Your child's face is not visible in this video, so it cannot be "
                               "analysed. Please film your child from the front.", **info}
        return {"relevant": True, "reason": "ok", "message": None, **info}

    @staticmethod
    def _eye_contact(times, facing, detected):
        known = [f for f in facing if f is not None]
        face_pct = 100 * len(known) / max(int(detected.sum()), 1)
        pct = 100 * sum(known) / len(known) if known else 0.0
        # longest continuous stretch facing the camera
        longest, cur, start = 0.0, 0.0, None
        for t, f in zip(times, facing):
            if f:
                start = t if start is None else start
                cur = t - start
                longest = max(longest, cur)
            else:
                start = None
        episodes, run = 0, False
        for f in facing:
            if f and not run:
                episodes += 1
            run = bool(f)
        minutes = max((times[-1] - times[0]) / 60, 1e-6)
        return {
            "percent": round(pct, 1),
            "face_visible_percent": round(min(face_pct, 100), 1),
            "looks_per_minute": round(episodes / minutes, 1),
            "longest_look_seconds": round(longest, 1),
            "method": "Head orientation from YOLO face keypoints (nose and eyes); facing the "
                      "camera is used as a proxy for looking at the parent.",
        }

    @staticmethod
    def _name_response(times, facing, detected, calls):
        if not calls:
            return {"tested": False, "calls": [],
                    "note": "No name calls were recorded, so response to name was not measured."}
        out = []
        facing = np.array([bool(f) for f in facing])
        for c in calls:
            if c > times[-1]:
                continue
            at = np.searchsorted(times, c)
            before = facing[max(at - 3, 0):at + 1]
            if len(before) and before.mean() > 0.66:
                out.append({"time": round(c, 1), "result": "already_looking",
                            "latency_seconds": None})
                continue
            win = (times > c) & (times <= c + NAME_WINDOW)
            if win.any() and detected[win].mean() < 0.5:
                out.append({"time": round(c, 1), "result": "not_visible", "latency_seconds": None})
                continue
            idx = np.where(win & facing)[0]
            # need 2 consecutive facing frames to count as a real turn
            hit = next((i for i in idx if i + 1 < len(facing) and facing[i + 1]), None)
            if hit is None:
                out.append({"time": round(c, 1), "result": "no_response", "latency_seconds": None})
            else:
                out.append({"time": round(c, 1), "result": "responded",
                            "latency_seconds": round(float(times[hit] - c), 2)})
        tested = [o for o in out if o["result"] in ("responded", "no_response")]
        responded = [o for o in tested if o["result"] == "responded"]
        return {
            "tested": len(tested) > 0,
            "calls": out,
            "responded": len(responded),
            "tested_calls": len(tested),
            "response_rate_percent": round(100 * len(responded) / len(tested), 1) if tested else None,
            "mean_latency_seconds": (round(float(np.mean([o["latency_seconds"] for o in responded])), 2)
                                     if responded else None),
            "note": None if tested else ("Your child was not visible or was already looking at you "
                                         "when the name was called, so the response could not be measured."),
        }

    @staticmethod
    def _expressions(expr_times, probs):
        if len(probs) < 5:
            return {"measured": False, "faces_analysed": int(len(probs)),
                    "note": "Not enough clear views of your child's face to read expressions."}
        labels = probs.argmax(1)
        share = {e: round(100 * float((labels == i).mean()), 1) for i, e in enumerate(EMOTIONS)}
        happy = probs[:, EMOTIONS.index("happy")] > 0.5
        smiles = int(np.sum(happy[1:] & ~happy[:-1]) + happy[0])
        minutes = max((expr_times[-1] - expr_times[0]) / 60, 1e-6) if len(expr_times) > 1 else 1
        variety = int(sum(v >= 5 for k, v in share.items()))
        return {
            "measured": True,
            "faces_analysed": int(len(probs)),
            "distribution_percent": share,
            "dominant": max(share, key=share.get),
            "smiles": smiles,
            "smiles_per_minute": round(smiles / minutes, 1),
            "variety": variety,
            "neutral_percent": share["neutral"],
        }

    def _repetitive(self, times, kps, crops=None, kept=None):
        self._stim_info = {}
        if self.stim is None:
            return {"measured": False, "episodes": [],
                    "note": "The repetitive-movement model has not been trained yet."}
        if self.vmae is not None:
            from .videomae_stim import raw_starts
            starts = raw_starts(len(kps), self.stim["app_stride"])
            n_cls = len(self.stim["classes"])
            none_i = self.stim["classes"].index("none")
            rf = self.stim.get("rf_model")
            if rf is not None and len(starts):
                # ensemble with a cascade: cheap Random Forest on every clip, VideoMAE only where
                # the RF sees a possible behaviour (see CASCADE_MIN – the result is unchanged)
                from .pose_features import WINDOW, window_features
                x = np.stack([window_features(kps[s:s + WINDOW], FPS) for s in starts])
                p_rf = np.zeros((len(starts), n_cls))
                p_rf[:, rf.classes_] = rf.predict_proba(x)
                beh = np.delete(p_rf, none_i, axis=1).max(axis=1)
                todo = np.where(beh >= CASCADE_MIN)[0]
                probs = p_rf.copy()        # skipped clips can never reach STIM_MIN_PROB
                if len(todo):
                    _, p_v = self.vmae.predict(kept, len(kps), self.stim["app_stride"],
                                               starts=[starts[j] for j in todo])
                    probs[todo] = (p_v + p_rf[todo]) / 2
                self._stim_info = {"clips_total": len(starts), "clips_sent_to_videomae": int(len(todo)),
                                   "device": self.vmae.device}
            else:
                starts, probs = self.vmae.predict(kept, len(kps), self.stim["app_stride"])
                self._stim_info = {"clips_total": len(starts),
                                   "clips_sent_to_videomae": len(starts), "device": self.vmae.device}
        else:
            starts, probs = predict_windows(self.stim, kps, crops, self.embedder)
        classes = self.stim["classes"]
        w = self.stim["window"]
        if not starts:
            return {"measured": False, "episodes": [], "note": "Video too short."}
        none_i = classes.index("none")
        best = probs.argmax(1)
        active = [(b if b != none_i and probs[j, b] >= STIM_MIN_PROB else none_i)
                  for j, b in enumerate(best)]
        episodes, j = [], 0
        while j < len(active):
            if active[j] == none_i:
                j += 1
                continue
            k = j
            while k + 1 < len(active) and active[k + 1] == active[j]:
                k += 1
            if k - j + 1 >= STIM_MIN_WINDOWS:
                c = classes[active[j]]
                s, e = times[starts[j]], times[min(starts[k] + w - 1, len(times) - 1)]
                episodes.append({"behaviour": c, "label": CLASS_LABELS.get(c, c),
                                 "start": round(float(s), 1), "end": round(float(e), 1),
                                 "confidence": round(float(probs[j:k + 1, active[j]].mean()), 2)})
            j = k + 1
        totals = {}
        for ep in episodes:
            totals[ep["behaviour"]] = round(totals.get(ep["behaviour"], 0) + ep["end"] - ep["start"], 1)
        return {"measured": True, "episodes": episodes, "seconds_by_behaviour": totals,
                "total_seconds": round(sum(totals.values()), 1)}

    @staticmethod
    def _flags(eye, name, expr, stim):
        """Plain-language observations. Thresholds are screening heuristics, not clinical cut-offs."""
        flags = []
        if eye["face_visible_percent"] >= 40 and eye["percent"] < 30:
            flags.append({"area": "eye_contact",
                          "text": f"Looked towards you only {eye['percent']}% of the time."})
        if name.get("tested") and name.get("response_rate_percent") is not None \
                and name["response_rate_percent"] < 50:
            flags.append({"area": "name_response",
                          "text": f"Turned to their name {name['responded']} of "
                                  f"{name['tested_calls']} times."})
        if expr.get("measured") and expr["smiles"] == 0 and expr["neutral_percent"] > 80:
            flags.append({"area": "expressions",
                          "text": "Showed few facial expressions and no smiles."})
        if stim.get("measured"):
            secs = stim.get("total_seconds", 0)
            pct = stim.get("percent_of_video", 0)
            if secs >= 5 and pct >= STIM_FLAG_MIN_PCT:
                kinds = ", ".join(CLASS_LABELS[k].lower() for k in stim["seconds_by_behaviour"])
                amount = "Frequent" if pct > STIM_FREQUENT_PCT else "Some"
                flags.append({"area": "repetitive_movements",
                              "text": f"{amount} repetitive movements: {secs} s, "
                                      f"{pct}% of the video ({kinds})."})
        return flags