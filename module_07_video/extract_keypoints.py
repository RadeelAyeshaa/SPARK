"""
Step 2 – run YOLO11-Pose on every video once and save the keypoints (slow step, done once).

Usage:
    python module_07_video/extract_keypoints.py
    python module_07_video/extract_keypoints.py --extra_folder my_clips   # optional own clips

--extra_folder: optional extra training clips you recorded or collected yourself, sorted into
sub-folders named after the label, e.g. my_clips/none/*.mp4 (normal play),
my_clips/armflapping/*.mp4. The whole clip gets that label.

Output: module_07_video/data/keypoints/<video_id>.npz  (times, kps (T,17,3), label info)
"""
import argparse
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parent / "backend"
sys.path.insert(0, str(BACKEND))

from video.pose_features import CLASSES, FPS, extract_pose_sequence  # noqa: E402

VIDEO_EXT = {".mp4", ".avi", ".mov", ".mkv", ".webm"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos", default=str(HERE / "data" / "ssbd_videos"))
    ap.add_argument("--extra_folder", default=None)
    ap.add_argument("--out", default=str(HERE / "data" / "keypoints"))
    ap.add_argument("--weights", default=str(BACKEND / "video" / "models" / "yolo11n-pose.pt"))
    args = ap.parse_args()

    from ultralytics import YOLO
    model = YOLO(args.weights)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    jobs = [(p, p.stem, "ssbd") for p in sorted(Path(args.videos).glob("*")) if p.suffix.lower() in VIDEO_EXT]
    if args.extra_folder:
        for p in sorted(Path(args.extra_folder).rglob("*")):
            if p.suffix.lower() in VIDEO_EXT:
                label = p.parent.name.lower()
                if label not in CLASSES:
                    print(f"skip {p}: folder name must be one of {CLASSES}")
                    continue
                jobs.append((p, f"extra_{label}_{p.stem}", label))

    print(f"{len(jobs)} videos to process")
    for i, (path, vid, source) in enumerate(jobs, 1):
        target = out / f"{vid}.npz"
        if target.exists():
            continue
        print(f"[{i}/{len(jobs)}] {path.name}")
        try:
            times, kps = extract_pose_sequence(path, model, fps=FPS)
        except Exception as e:
            print("   failed:", e)
            continue
        found = (kps[:, :, 2].max(axis=1) > 0.3).mean() if len(kps) else 0
        print(f"   {len(times)} frames, child found in {found:.0%}")
        np.savez_compressed(target, times=times, kps=kps, source=source)
    print("Next: python module_07_video/train_stimming.py")


if __name__ == "__main__":
    main()
