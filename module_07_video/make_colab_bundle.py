"""
Pack everything the Colab notebook needs into one zip to upload to Google Drive.

Usage (from the ASD folder):
    python module_07_video/make_colab_bundle.py
-> module_07_video/ssbd_colab.zip   (upload it to Google Drive: My Drive/SPARK/ssbd_colab.zip)
"""
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKEND_VIDEO = HERE.parent / "backend" / "video"
DATA = HERE / "data"


def main():
    out = HERE / "ssbd_colab.zip"
    videos = sorted(p for p in (DATA / "ssbd_videos").glob("*") if p.is_file())
    kps = sorted(p for p in (DATA / "keypoints").glob("*.npz") if not p.name.startswith("extra_"))
    if not videos or not kps:
        raise SystemExit("Missing data/ssbd_videos or data/keypoints – run prepare_ssbd.py and "
                         "extract_keypoints.py first.")
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_STORED) as z:   # videos are already compressed
        for p in videos:
            z.write(p, f"ssbd_videos/{p.name}")
        for p in kps:
            z.write(p, f"keypoints/{p.name}")
        z.write(DATA / "ssbd_annotations.csv", "ssbd_annotations.csv")
        z.writestr("sparkvideo/__init__.py", "")
        for f in ("pose_features.py", "videomae_stim.py"):
            z.write(BACKEND_VIDEO / f, f"sparkvideo/{f}")
    size = out.stat().st_size / 1e6
    print(f"Wrote {out} ({size:.0f} MB): {len(videos)} videos, {len(kps)} keypoint files")
    print("Upload it to Google Drive as: My Drive/SPARK/ssbd_colab.zip")


if __name__ == "__main__":
    main()
