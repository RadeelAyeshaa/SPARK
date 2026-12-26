"""
Step 2b – video (appearance) features with a pretrained deep video network (transfer learning).

For every video that already has keypoints (step 2), each ~1 s a 2-second clip of the child
(cropped around the pose keypoints, 16 frames, 112x112) goes through R(2+1)D-18 pretrained on
Kinetics-400 (400 human actions). The network is frozen; its 512-dimensional output is used as
features by train_stimming.py --features fusion.

Usage:
    python module_07_video/extract_clip_embeddings.py
    python module_07_video/extract_clip_embeddings.py --extra_folder my_clips   # if used in step 2

Output: module_07_video/data/embeddings/<video_id>.npz  (starts, emb (n, 512))
The pretrained weights are downloaded once and copied to backend/video/models/r2plus1d_18.pth
so the app can use them offline.
"""
import argparse
import sys
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parent / "backend"
sys.path.insert(0, str(BACKEND))

from video.pose_features import (EMB_STRIDE, FPS, WINDOW, VideoEmbedder, child_crop,  # noqa: E402
                                 iter_frames, make_windows)

VIDEO_EXT = (".mp4", ".webm", ".mkv", ".avi", ".mov")


def find_video(vid: str, source: str, videos_dir: Path, extra: Path | None):
    if source == "ssbd":
        cands = [p for p in videos_dir.glob(f"{vid}.*") if p.suffix.lower() in VIDEO_EXT]
    else:
        if extra is None:
            return None
        stem = vid[len(f"extra_{source}_"):]
        cands = [p for p in (extra / source).glob(f"{stem}.*") if p.suffix.lower() in VIDEO_EXT]
    return cands[0] if cands else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keypoints", default=str(HERE / "data" / "keypoints"))
    ap.add_argument("--videos", default=str(HERE / "data" / "ssbd_videos"))
    ap.add_argument("--extra_folder", default=None)
    ap.add_argument("--out", default=str(HERE / "data" / "embeddings"))
    ap.add_argument("--weights", default=str(BACKEND / "video" / "models" / "r2plus1d_18.pth"))
    ap.add_argument("--no_pretrained", action="store_true", help="code testing only")
    args = ap.parse_args()

    embedder = VideoEmbedder(args.weights, pretrained=not args.no_pretrained)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    extra = Path(args.extra_folder) if args.extra_folder else None
    files = sorted(Path(args.keypoints).glob("*.npz"))
    print(f"{len(files)} videos with keypoints")

    for i, f in enumerate(files, 1):
        target = out / f.name
        if target.exists():
            continue
        d = np.load(f, allow_pickle=True)
        kps, source = d["kps"], str(d["source"])
        path = find_video(f.stem, source, Path(args.videos), extra)
        if path is None:
            print(f"[{i}/{len(files)}] {f.stem}: video file not found, skipped")
            continue
        t0 = time.time()
        # same frame sampling as extract_keypoints.py, so frame t matches keypoints t
        crops = []
        for t, (_, frame) in enumerate(iter_frames(path, FPS)):
            if t >= len(kps):
                break
            kp = kps[t] if kps[t, :, 2].max() > 0 else None
            crops.append(child_crop(frame, kp))
        if len(crops) < WINDOW:
            print(f"[{i}/{len(files)}] {f.stem}: too short, skipped")
            continue
        crops = np.stack(crops)
        starts = make_windows(len(crops), WINDOW, EMB_STRIDE)
        emb = embedder.embed(crops, starts)
        np.savez_compressed(target, starts=np.array(starts), emb=emb.astype(np.float32))
        print(f"[{i}/{len(files)}] {f.stem}: {len(starts)} clips in {time.time() - t0:.0f}s")
    print("Next: python module_07_video/train_stimming.py --features fusion")


if __name__ == "__main__":
    main()
