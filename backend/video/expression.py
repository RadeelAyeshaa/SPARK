"""
Facial expression recognition (7 classes) for the video module.

Network: the FER-2013 expression CNN (48x48 grayscale face -> angry, disgust, fear, happy,
sad, surprise, neutral) published with the open-source DeepFace library. The original weights
are Keras; this file rebuilds the same architecture in PyTorch and loads them, so the backend
does not need TensorFlow.
"""
from pathlib import Path

import cv2
import h5py
import numpy as np
import torch
from torch import nn

EMOTIONS = ["angry", "disgust", "fear", "happy", "sad", "surprise", "neutral"]
WEIGHTS = Path(__file__).resolve().parent / "models" / "facial_expression_model_weights.h5"


class ExpressionCNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1 = nn.Conv2d(1, 64, 5)
        self.pool1 = nn.MaxPool2d(5, 2)
        self.conv2 = nn.Conv2d(64, 64, 3)
        self.conv3 = nn.Conv2d(64, 64, 3)
        self.pool2 = nn.AvgPool2d(3, 2)
        self.conv4 = nn.Conv2d(64, 128, 3)
        self.conv5 = nn.Conv2d(128, 128, 3)
        self.pool3 = nn.AvgPool2d(3, 2)
        self.fc1 = nn.Linear(128, 1024)
        self.fc2 = nn.Linear(1024, 1024)
        self.fc3 = nn.Linear(1024, 7)

    def forward(self, x):                      # x: (n, 1, 48, 48), values 0-1
        x = self.pool1(torch.relu(self.conv1(x)))
        x = torch.relu(self.conv3(torch.relu(self.conv2(x))))
        x = self.pool2(x)
        x = torch.relu(self.conv5(torch.relu(self.conv4(x))))
        x = self.pool3(x)                      # (n, 128, 1, 1)
        x = torch.flatten(x, 1)
        x = torch.relu(self.fc1(x))
        x = torch.relu(self.fc2(x))
        return torch.softmax(self.fc3(x), 1)


def load_expression_model(path=WEIGHTS) -> ExpressionCNN:
    model = ExpressionCNN()
    with h5py.File(path, "r") as f:
        def get(layer, kind):
            return np.array(f[layer][layer][f"{kind}:0"])
        convs = ["conv1", "conv2", "conv3", "conv4", "conv5"]
        for i, name in enumerate(convs, 1):
            k = get(f"conv2d_{i}", "kernel")              # (kh, kw, in, out) -> (out, in, kh, kw)
            getattr(model, name).weight.data = torch.tensor(k.transpose(3, 2, 0, 1))
            getattr(model, name).bias.data = torch.tensor(get(f"conv2d_{i}", "bias"))
        for i, name in enumerate(["fc1", "fc2", "fc3"], 1):
            getattr(model, name).weight.data = torch.tensor(get(f"dense_{i}", "kernel").T)
            getattr(model, name).bias.data = torch.tensor(get(f"dense_{i}", "bias"))
    model.eval()
    return model


def face_box_from_keypoints(kp: np.ndarray, frame_shape, min_conf: float = 0.5):
    """Square face box from the pose keypoints (nose, eyes, ears). Returns (x0, y0, x1, y1) or None."""
    nose, le, re, lear, rear = kp[0], kp[1], kp[2], kp[3], kp[4]
    if min(nose[2], le[2], re[2]) < min_conf:
        return None
    eye_d = np.hypot(*(le[:2] - re[:2]))
    if lear[2] >= min_conf and rear[2] >= min_conf:
        width = max(np.hypot(*(lear[:2] - rear[:2])) * 1.15, eye_d * 2.4)
    else:
        width = eye_d * 2.6
    if width < 16:                              # face too small to read an expression
        return None
    cx = (le[0] + re[0] + nose[0]) / 3
    cy = (le[1] + re[1]) / 2 * 0.6 + nose[1] * 0.4 + width * 0.12
    h, w = frame_shape[:2]
    half = width * 0.62
    x0, y0 = int(max(cx - half, 0)), int(max(cy - half * 1.05, 0))
    x1, y1 = int(min(cx + half, w)), int(min(cy + half * 1.1, h))
    if x1 - x0 < 12 or y1 - y0 < 12:
        return None
    return x0, y0, x1, y1


@torch.no_grad()
def predict_expressions(model: ExpressionCNN, faces: list[np.ndarray]) -> np.ndarray:
    """faces: list of BGR face crops -> (n, 7) probabilities."""
    if not faces:
        return np.zeros((0, 7), dtype=np.float32)
    x = []
    for face in faces:
        g = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY)
        g = cv2.resize(g, (48, 48), interpolation=cv2.INTER_AREA)
        x.append(g.astype(np.float32) / 255.0)
    x = torch.tensor(np.stack(x))[:, None]
    return model(x).numpy()
