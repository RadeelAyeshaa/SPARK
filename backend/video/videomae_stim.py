"""
Repetitive-movement model v3: VideoMAE fine-tuned on SSBD (trained in Google Colab with
module_07_video/colab_finetune_videomae.ipynb).

Shared by the Colab notebook (training) and the backend (prediction), so both prepare clips the
same way:
  frames sampled at FPS (15) -> every FRAME_STEP-th frame (7.5 fps) -> child crop 224x224
  -> clips of 16 kept frames (~2.1 s) -> VideoMAE -> none / armflapping / headbanging / spinning
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import torch

from .pose_features import CLASSES, FPS, child_crop  # noqa: F401  (re-exported for the notebook)

FRAME_STEP = 2            # keep every 2nd analysed frame -> 7.5 fps
CLIP_LEN = 16             # VideoMAE input length (kept frames)
RAW_WINDOW = CLIP_LEN * FRAME_STEP   # 32 analysed frames ~ 2.1 s
SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def to_pixel_values(clips: np.ndarray) -> torch.Tensor:
    """clips: (n, 16, 224, 224, 3) uint8 RGB -> (n, 16, 3, 224, 224) normalised float tensor."""
    x = clips.astype(np.float32) / 255.0
    x = (x - MEAN) / STD
    return torch.from_numpy(x).permute(0, 1, 4, 2, 3).contiguous()


def raw_starts(n_raw: int, stride: int) -> list[int]:
    """Start indices (in analysed 15-fps frames) of all clips; each covers RAW_WINDOW frames."""
    if n_raw < RAW_WINDOW:
        return []
    return list(range(0, n_raw - RAW_WINDOW + 1, stride))


class VideoMAEStim:
    """Loads the fine-tuned model folder exported by the Colab notebook.
    Uses the GPU automatically when PyTorch can see one (much faster than the CPU)."""

    def __init__(self, model_dir: str | Path, device: str | None = None):
        from transformers import VideoMAEForVideoClassification
        if device is None:
            device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = VideoMAEForVideoClassification.from_pretrained(str(model_dir)).eval().to(device)
        if device == "cuda":
            self.model = self.model.half()
        self.device = device

    @torch.no_grad()
    def predict(self, kept_crops: dict[int, np.ndarray], n_raw: int, stride: int,
                batch: int = 4, starts: list[int] | None = None) -> tuple[list[int], np.ndarray]:
        """kept_crops: {analysed-frame index (multiple of FRAME_STEP): 224x224x3 crop}.
        starts: clip start indices to classify (default: every `stride` frames).
        Returns clip start indices and class probabilities (n, 4)."""
        if starts is None:
            starts = raw_starts(n_raw, stride)
        blank = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
        probs = []
        for i in range(0, len(starts), batch):
            clips = []
            for s in starts[i:i + batch]:
                base = s - s % FRAME_STEP
                clips.append(np.stack([kept_crops.get(base + k * FRAME_STEP, blank)
                                       for k in range(CLIP_LEN)]))
            x = to_pixel_values(np.stack(clips)).to(self.device)
            if self.device == "cuda":
                x = x.half()
            logits = self.model(pixel_values=x).logits.float()
            probs.append(torch.softmax(logits, -1).cpu().numpy())
        return starts, (np.concatenate(probs) if probs else np.zeros((0, len(CLASSES))))
