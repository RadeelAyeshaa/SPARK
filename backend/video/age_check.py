"""
Child / adult check for the video module.

SPARK is made for children aged 12-36 months, so videos of adults (or older children) must be
rejected before any observations are shown. Two independent signals are combined:

1. Face age classifier (main signal)
   A Vision Transformer fine-tuned on the FairFace dataset ("nateraw/vit-age-classifier",
   Hugging Face) predicts an age group for each face crop: 0-2, 3-9, 10-19, 20-29, ... 70+.
   The face crops are the same ones the expression model already uses. For every crop we take
   P(child) = P(0-2) + P(3-9) and average over the video.

2. Body proportions (backup when there are too few clear faces)
   Young children have big heads compared with their shoulders. From the YOLO pose keypoints
   we measure shoulder width / head width (ear to ear) in frames where the child faces the
   camera. Typical values: toddlers about 1.6-2.1, adults about 2.5-3.0.

The check only rejects a video when the evidence clearly says "not a young child". If neither
signal can be measured, the video is analysed as before (the result notes that age was not checked).
"""
from __future__ import annotations

import logging
from pathlib import Path

import cv2
import numpy as np

logger = logging.getLogger(__name__)

MODEL_ID = "nateraw/vit-age-classifier"
LOCAL_DIR = Path(__file__).resolve().parent / "models" / "vit_age_classifier"
CHILD_GROUPS = ("0-2", "3-9")

MAX_FACES = 24               # faces sampled evenly across the video
MIN_FACES = 5                # need at least this many faces to trust the face signal
CHILD_PROB_REJECT = 0.30     # mean P(child) below this -> not a young child
CHILD_PROB_ACCEPT = 0.55     # mean P(child) above this -> child
RATIO_ADULT = 2.45           # shoulder/head width above this -> adult body proportions
MIN_RATIO_FRAMES = 15

ADULT_MESSAGE = ("This video seems to show an adult or an older child. SPARK can only analyse "
                 "videos of young children (1 to 3 years). Please record your child, and make sure "
                 "only your child is in the picture.")

# COCO keypoint indices (YOLO pose)
LEAR, REAR, LSHO, RSHO = 3, 4, 5, 6


class AgeChecker:
    def __init__(self, model_id: str = MODEL_ID, local_dir: Path = LOCAL_DIR):
        import torch
        from transformers import AutoImageProcessor, AutoModelForImageClassification

        self.torch = torch
        source = str(local_dir) if (local_dir / "config.json").exists() else model_id
        self.processor = AutoImageProcessor.from_pretrained(source)
        self.model = AutoModelForImageClassification.from_pretrained(source).eval()
        if source == model_id:                     # first run: keep a copy so it works offline later
            try:
                local_dir.mkdir(parents=True, exist_ok=True)
                self.processor.save_pretrained(local_dir)
                self.model.save_pretrained(local_dir)
            except Exception as e:
                logger.warning("Could not save the age model locally: %s", e)
        labels = self.model.config.id2label
        self.child_idx = [int(i) for i, name in labels.items() if str(name).strip() in CHILD_GROUPS]
        if not self.child_idx:
            raise ValueError(f"Age model has no child age groups in its labels: {labels}")

    # ------------------------------------------------------------------ signals
    def child_probabilities(self, faces: list[np.ndarray]) -> np.ndarray:
        """BGR face crops -> P(age 0-9) for each crop."""
        if not faces:
            return np.zeros(0, dtype=np.float32)
        idx = np.linspace(0, len(faces) - 1, min(MAX_FACES, len(faces))).round().astype(int)
        images = [cv2.cvtColor(faces[i], cv2.COLOR_BGR2RGB) for i in idx]
        with self.torch.no_grad():
            inputs = self.processor(images=images, return_tensors="pt")
            probs = self.model(**inputs).logits.softmax(-1).numpy()
        return probs[:, self.child_idx].sum(axis=1)

    @staticmethod
    def shoulder_head_ratio(kps: np.ndarray, facing: list) -> tuple[float | None, int]:
        """Median shoulder width / ear-to-ear width over frames where the person faces the camera."""
        ratios = []
        for kp, f in zip(kps, facing):
            if not f or min(kp[LEAR, 2], kp[REAR, 2], kp[LSHO, 2], kp[RSHO, 2]) < 0.5:
                continue
            head = np.hypot(*(kp[LEAR, :2] - kp[REAR, :2]))
            shoulders = np.hypot(*(kp[LSHO, :2] - kp[RSHO, :2]))
            if head > 5:
                ratios.append(shoulders / head)
        if len(ratios) < MIN_RATIO_FRAMES:
            return None, len(ratios)
        return float(np.median(ratios)), len(ratios)

    # ------------------------------------------------------------------ decision
    def check(self, faces: list[np.ndarray], kps: np.ndarray, facing: list) -> dict:
        p_child = self.child_probabilities(faces)
        ratio, ratio_frames = self.shoulder_head_ratio(kps, facing)
        mean_p = float(p_child.mean()) if len(p_child) else None

        out = {
            "faces_checked": int(len(p_child)),
            "child_probability": None if mean_p is None else round(mean_p, 2),
            "shoulder_head_ratio": None if ratio is None else round(ratio, 2),
            "ratio_frames": ratio_frames,
            "method": "FairFace ViT age classifier on face crops + shoulder/head width ratio from pose keypoints",
        }

        if len(p_child) >= MIN_FACES:
            if mean_p < CHILD_PROB_REJECT:
                # the body ratio can overrule a doubtful face result only if it clearly says "child"
                if ratio is not None and ratio < 2.0 and mean_p > 0.15:
                    return {**out, "is_child": None, "decided_by": "uncertain",
                            "message": None}
                return {**out, "is_child": False, "decided_by": "face_age", "message": ADULT_MESSAGE}
            if mean_p > CHILD_PROB_ACCEPT:
                return {**out, "is_child": True, "decided_by": "face_age", "message": None}
            # in between: let the body proportions decide if available
            if ratio is not None:
                adult = ratio > RATIO_ADULT
                return {**out, "is_child": not adult, "decided_by": "face_age+body",
                        "message": ADULT_MESSAGE if adult else None}
            return {**out, "is_child": None, "decided_by": "uncertain", "message": None}

        if ratio is not None:                       # too few faces: body proportions only
            adult = ratio > RATIO_ADULT
            return {**out, "is_child": not adult, "decided_by": "body",
                    "message": ADULT_MESSAGE if adult else None}

        return {**out, "is_child": None, "decided_by": "not_measured", "message": None}
