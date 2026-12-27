"""
SPARK – Module 7 (Video Analysis): shared pose code.

Used by BOTH the training scripts (module_07_video/) and the backend analyzer, so the
features the model is trained on are computed exactly the same way at prediction time.

Pipeline
  video --(sample at FPS)--> frames --(YOLO11-Pose)--> 17 COCO keypoints of the child per frame
        --> sliding windows of WINDOW frames --> movement features / raw signals
        --> stimming classifier (arm flapping / head banging / spinning / none)
"""
from __future__ import annotations

import cv2
import numpy as np
import torch
from torch import nn

FPS = 15                 # frames analysed per second (flapping is ~2-6 Hz, needs >= 12 fps)
WINDOW = 30              # 2 s windows
STRIDE = 8               # ~0.5 s step between windows
KP_CONF = 0.3            # keypoints below this confidence are treated as missing

CLASSES = ["none", "armflapping", "headbanging", "spinning"]
CLASS_LABELS = {
    "none": "No repetitive movement",
    "armflapping": "Arm / hand flapping",
    "headbanging": "Head banging",
    "spinning": "Spinning",
}

# COCO keypoint indices
NOSE, LEYE, REYE, LEAR, REAR = 0, 1, 2, 3, 4
LSHO, RSHO, LELB, RELB, LWRI, RWRI = 5, 6, 7, 8, 9, 10
LHIP, RHIP = 11, 12


# ----------------------------------------------------------------------------- video reading
def iter_frames(video_path: str, fps: int = FPS, start: float | None = None,
                end: float | None = None, max_seconds: float | None = None):
    """Yield (time_seconds, BGR frame) sampled at roughly `fps` frames per second.
    Uses the real timestamps of the video (works for mp4, avi, mov and browser webm)."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError(f"Cannot open video: {video_path}")
    native = cap.get(cv2.CAP_PROP_FPS)
    if not native or native > 240 or np.isnan(native):
        native = 30.0
    if start:
        cap.set(cv2.CAP_PROP_POS_MSEC, start * 1000)
    step = 1.0 / fps
    next_t = start or 0.0
    idx = -1
    last_t = -1.0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        idx += 1
        t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0
        if t <= 0 or t <= last_t:          # some containers give no timestamps
            t = (start or 0.0) + idx / native
        last_t = t
        if end is not None and t > end:
            break
        if max_seconds is not None and t > max_seconds:
            break
        if t + 1e-6 >= next_t:
            next_t += step
            if t > next_t:                 # catch up after gaps
                next_t = t + step
            yield t, frame
    cap.release()


# ----------------------------------------------------------------------------- person selection
def select_person(result, prev_center=None):
    """Pick one person from a YOLO pose result: the one closest to the person tracked in the
    previous frame, otherwise the largest. Returns (keypoints (17,3) in pixels, box) or (None, None)."""
    if result.keypoints is None or result.boxes is None or len(result.boxes) == 0:
        return None, None
    boxes = result.boxes.xyxy.cpu().numpy()
    kps = result.keypoints.data.cpu().numpy()          # (n, 17, 3): x, y, conf
    if kps.ndim != 3 or kps.shape[1] != 17:
        return None, None
    areas = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
    centers = np.c_[(boxes[:, 0] + boxes[:, 2]) / 2, (boxes[:, 1] + boxes[:, 3]) / 2]
    if prev_center is not None:
        diag = np.sqrt(areas.max())
        d = np.linalg.norm(centers - prev_center, axis=1) / max(diag, 1.0)
        i = int(np.argmin(d - 0.1 * areas / areas.max()))
    else:
        i = int(np.argmax(areas))
    return kps[i], boxes[i]


def extract_pose_sequence(video_path, pose_model, fps=FPS, start=None, end=None,
                          max_seconds=None, imgsz=480):
    """Run the pose model over a video. Returns times (T,) and keypoints (T, 17, 3) with
    x, y in pixels and confidence; frames without a person are all-zero."""
    times, seq = [], []
    prev = None
    for t, frame in iter_frames(video_path, fps, start, end, max_seconds):
        res = pose_model.predict(frame, imgsz=imgsz, verbose=False)[0]
        kp, box = select_person(res, prev)
        if kp is None:
            kp = np.zeros((17, 3), dtype=np.float32)
        else:
            prev = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])
        times.append(t)
        seq.append(kp.astype(np.float32))
    if not seq:
        return np.zeros(0), np.zeros((0, 17, 3), dtype=np.float32)
    return np.array(times), np.stack(seq)


# ----------------------------------------------------------------------------- signals
SIGNAL_NAMES = [
    "lwrist_x", "lwrist_y", "rwrist_x", "rwrist_y",     # wrists relative to their shoulder
    "lelbow_x", "lelbow_y", "relbow_x", "relbow_y",     # elbows relative to their shoulder
    "nose_x", "nose_y",                                 # head relative to mid-shoulder
    "body_x", "body_y",                                 # mid-shoulder position (rocking / sway)
    "shoulder_width",                                   # signed: changes sign when spinning
    "face_visible",                                     # 1 when both eyes are visible
]


def _interp_missing(a: np.ndarray) -> np.ndarray:
    """Linearly fill NaNs in a 1-D signal (edges get the nearest value, all-NaN -> 0)."""
    a = a.astype(np.float64).copy()
    bad = np.isnan(a)
    if bad.all():
        return np.zeros_like(a)
    if bad.any():
        idx = np.arange(len(a))
        a[bad] = np.interp(idx[bad], idx[~bad], a[~bad])
    return a


def window_signals(kps: np.ndarray) -> np.ndarray:
    """Turn a window of keypoints (W, 17, 3) into normalised body-movement signals (C, W).
    Positions are made relative to the shoulders and divided by the body size, so the result
    does not depend on where the child is in the frame or how far from the camera."""
    xy = kps[:, :, :2].astype(np.float64)
    conf = kps[:, :, 2]
    xy[conf < KP_CONF] = np.nan

    def p(i):
        return xy[:, i, 0], xy[:, i, 1]

    lsx, lsy = p(LSHO)
    rsx, rsy = p(RSHO)
    msx, msy = (lsx + rsx) / 2, (lsy + rsy) / 2
    # body size: shoulder distance, or nose-to-shoulders distance when turned sideways
    sw = np.hypot(lsx - rsx, lsy - rsy)
    nx, ny = p(NOSE)
    neck = np.hypot(nx - msx, ny - msy) * 2.0
    size = np.nanmedian(np.fmax(sw, neck)) if np.isfinite(np.fmax(sw, neck)).any() else np.nan
    if not np.isfinite(size) or size < 1:
        size = 100.0

    sig = []
    for (jx, jy), (ox, oy) in [(p(LWRI), (lsx, lsy)), (p(RWRI), (rsx, rsy)),
                               (p(LELB), (lsx, lsy)), (p(RELB), (rsx, rsy))]:
        sig += [(jx - ox) / size, (jy - oy) / size]
    sig += [(nx - msx) / size, (ny - msy) / size]
    sig += [(msx - np.nanmean(msx)) / size if np.isfinite(msx).any() else msx,
            (msy - np.nanmean(msy)) / size if np.isfinite(msy).any() else msy]
    sig += [(rsx - lsx) / size]            # image-left/right order flips when the child turns
    face = ((conf[:, LEYE] >= 0.5) & (conf[:, REYE] >= 0.5)).astype(np.float64)

    out = np.stack([_interp_missing(s) for s in sig] + [face])
    return np.clip(out, -5, 5).astype(np.float32)


def _band_stats(x: np.ndarray, fps: int):
    """Dominant frequency and share of movement energy in the 1.5-7 Hz band (typical for stims)."""
    x = x - x.mean()
    if np.allclose(x, 0):
        return 0.0, 0.0, 0.0
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    freqs = np.fft.rfftfreq(len(x), 1.0 / fps)
    spec[0] = 0
    total = spec.sum() + 1e-9
    band = spec[(freqs >= 1.5) & (freqs <= 7.0)].sum() / total
    slow = spec[(freqs > 0) & (freqs < 1.5)].sum() / total
    return float(freqs[np.argmax(spec)]), float(band), float(slow)


def window_features(kps: np.ndarray, fps: int = FPS) -> np.ndarray:
    """Hand-crafted features for the classical models (one row per window)."""
    s = window_signals(kps)
    feats = []
    for c in range(s.shape[0] - 1):        # all movement signals (not face_visible)
        x = s[c]
        v = np.diff(x)
        dom, band, slow = _band_stats(x, fps)
        zc = np.mean(np.abs(np.diff(np.sign(v))) > 0) if len(v) > 1 else 0.0
        feats += [x.std(), np.ptp(x), np.abs(v).mean() * fps, dom, band, slow, zc]
    sw = s[SIGNAL_NAMES.index("shoulder_width")]
    flips = np.sum(np.abs(np.diff(np.sign(sw[np.abs(sw) > 0.05]))) > 0) if (np.abs(sw) > 0.05).sum() > 1 else 0
    face = s[-1]
    conf = kps[:, :, 2]
    visible = (conf[:, [LSHO, RSHO]].min(axis=1) >= KP_CONF).mean()
    feats += [float(flips), face.mean(), np.abs(np.diff(face)).sum(), visible]
    return np.nan_to_num(np.array(feats, dtype=np.float32))


def feature_names():
    names = []
    for n in SIGNAL_NAMES[:-1]:
        names += [f"{n}_{k}" for k in ("std", "range", "speed", "dom_freq", "band_1.5_7hz",
                                       "band_slow", "zero_cross")]
    return names + ["shoulder_flips", "face_visible_frac", "face_visibility_changes",
                    "person_visible_frac"]


def make_windows(n_frames: int, window: int = WINDOW, stride: int = STRIDE):
    """Start indices of all windows over a sequence of n_frames."""
    if n_frames < window:
        return []
    return list(range(0, n_frames - window + 1, stride))


# ----------------------------------------------------------------------------- deep model
class StimCNN(nn.Module):
    """1-D CNN over the raw movement signals of a 2 s window (C channels x 30 frames)."""

    def __init__(self, n_channels: int = len(SIGNAL_NAMES), n_classes: int = len(CLASSES)):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv1d(n_channels, 32, 5, padding=2), nn.BatchNorm1d(32), nn.ReLU(),
            nn.Conv1d(32, 64, 5, padding=2), nn.BatchNorm1d(64), nn.ReLU(), nn.MaxPool1d(2),
            nn.Conv1d(64, 64, 3, padding=1), nn.BatchNorm1d(64), nn.ReLU(),
            nn.AdaptiveAvgPool1d(1), nn.Flatten(), nn.Dropout(0.3), nn.Linear(64, n_classes),
        )

    def forward(self, x):
        return self.net(x)


def predict_windows(bundle: dict, kps: np.ndarray, crops: np.ndarray | None = None,
                    embedder=None) -> tuple[list[int], np.ndarray]:
    """Run the trained stimming model (from train_stimming.py) over a keypoint sequence.
    crops/embedder are needed when the model uses video features (feature_set video/fusion).
    Returns window start indices and class probabilities (n_windows, n_classes)."""
    w, st = bundle["window"], bundle["stride"]
    starts = make_windows(len(kps), w, st)
    if not starts:
        return [], np.zeros((0, len(bundle["classes"])))
    fs = bundle.get("feature_set", "pose")
    if bundle["type"] == "sklearn" and fs in ("video", "fusion"):
        if crops is None or embedder is None:
            raise ValueError("This model needs video crops and the video embedder.")
        emb_starts = make_windows(len(kps), w, bundle.get("emb_stride", EMB_STRIDE))
        emb = nearest_embedding(starts, np.array(emb_starts), embedder.embed(crops, emb_starts, w))
        if fs == "video":
            x = emb
        else:
            x = np.hstack([np.stack([window_features(kps[s:s + w], bundle["fps"]) for s in starts]), emb])
        return starts, bundle["model"].predict_proba(x)
    if bundle["type"] == "cnn":
        model = StimCNN(len(SIGNAL_NAMES), len(bundle["classes"]))
        model.load_state_dict(bundle["state_dict"])
        model.eval()
        x = np.stack([window_signals(kps[s:s + w]) for s in starts])
        x = (x - bundle["mean"][None, :, None]) / bundle["std"][None, :, None]
        with torch.no_grad():
            probs = torch.softmax(model(torch.tensor(x, dtype=torch.float32)), 1).numpy()
    else:
        x = np.stack([window_features(kps[s:s + w], bundle["fps"]) for s in starts])
        probs = bundle["model"].predict_proba(x)
    return starts, probs


# ----------------------------------------------------------------------------- video (appearance) features
CROP = 112                 # input size of the pretrained video network
CLIP_FRAMES = 16           # frames per clip given to the video network (sampled from a 2 s window)
EMB_STRIDE = 16            # one video embedding every ~1 s; pose windows use the nearest one
_KINETICS_MEAN = np.array([0.43216, 0.394666, 0.37645], dtype=np.float32)
_KINETICS_STD = np.array([0.22803, 0.22145, 0.216989], dtype=np.float32)


def child_crop(frame: np.ndarray, kp: np.ndarray | None, size: int = CROP) -> np.ndarray:
    """Square crop around the child's visible keypoints (+ margin), resized to size x size RGB.
    If no child was found, the centre of the frame is used."""
    h, w = frame.shape[:2]
    pts = None if kp is None else kp[kp[:, 2] >= KP_CONF, :2]
    if pts is None or len(pts) < 3:
        side = min(h, w)
        cx, cy = w / 2, h / 2
    else:
        x0, y0 = pts.min(0)
        x1, y1 = pts.max(0)
        side = max(x1 - x0, y1 - y0) * 1.35 + 20
        side = min(max(side, min(h, w) * 0.25), max(h, w))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    half = side / 2
    x0, y0 = int(round(cx - half)), int(round(cy - half))
    x1, y1 = int(round(cx + half)), int(round(cy + half))
    pad = max(0, -x0, -y0, x1 - w, y1 - h)
    if pad:
        frame = cv2.copyMakeBorder(frame, pad, pad, pad, pad, cv2.BORDER_CONSTANT)
        x0, y0, x1, y1 = x0 + pad, y0 + pad, x1 + pad, y1 + pad
    crop = frame[y0:y1, x0:x1]
    crop = cv2.resize(crop, (size, size), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)


class VideoEmbedder:
    """Pretrained R(2+1)D-18 (Kinetics-400, 400 human actions) used as a frozen feature extractor:
    a 16-frame clip of the child -> 512-dimensional appearance+motion embedding (transfer learning)."""

    def __init__(self, weights_path=None, pretrained: bool = True, device: str = "cpu"):
        from pathlib import Path
        from torchvision.models.video import R2Plus1D_18_Weights, r2plus1d_18

        if weights_path is not None and Path(weights_path).exists():
            model = r2plus1d_18(weights=None)
            model.load_state_dict(torch.load(weights_path, map_location="cpu"))
        elif pretrained:
            model = r2plus1d_18(weights=R2Plus1D_18_Weights.KINETICS400_V1)   # downloads once
            if weights_path is not None:
                Path(weights_path).parent.mkdir(parents=True, exist_ok=True)
                torch.save(model.state_dict(), weights_path)          # keep a local copy for the app
        else:
            model = r2plus1d_18(weights=None)                          # only for code testing
        model.fc = nn.Identity()
        self.model = model.eval().to(device)
        self.device = device
        torch.set_num_threads(max(1, torch.get_num_threads()))

    @torch.no_grad()
    def embed(self, crops: np.ndarray, starts: list[int], window: int = WINDOW,
              batch: int = 8) -> np.ndarray:
        """crops: (T, 112, 112, 3) uint8 RGB. Returns (len(starts), 512)."""
        idx = np.linspace(0, window - 1, CLIP_FRAMES).round().astype(int)
        out = []
        for i in range(0, len(starts), batch):
            clips = np.stack([crops[s + idx] for s in starts[i:i + batch]]).astype(np.float32) / 255.0
            clips = (clips - _KINETICS_MEAN) / _KINETICS_STD                 # (n, T, H, W, C)
            x = torch.tensor(clips).permute(0, 4, 1, 2, 3).to(self.device)   # (n, C, T, H, W)
            out.append(self.model(x).cpu().numpy())
        return np.concatenate(out) if out else np.zeros((0, 512), dtype=np.float32)


def nearest_embedding(pose_starts, emb_starts: np.ndarray, emb: np.ndarray) -> np.ndarray:
    """For each pose window start, the embedding whose window start is closest."""
    emb_starts = np.asarray(emb_starts)
    j = np.abs(emb_starts[None, :] - np.asarray(pose_starts)[:, None]).argmin(1)
    return emb[j]
