"""
Step 1 – download the SSBD videos (Self-Stimulatory Behaviour Dataset, Rajagopalan et al. 2013).

SSBD is distributed as XML annotation files (one per video) with a YouTube URL and the
behaviour segments, e.g. <time>18:24</time> <category>armflapping</category>.

Usage (run on your own laptop – needs internet):
    pip install "yt-dlp[default]" deno
    python module_07_video/prepare_ssbd.py --ann_folder path/to/ssbd-release/Annotations
    # SSBD + SSBD+ (Lokegaonkar et al. 2023, github.com/sarl-iiitb/SSBDPlus-Dataset):
    python module_07_video/prepare_ssbd.py --ann_folder path/to/Annotations path/to/SSBDPlus-Dataset/actions

Output:
    module_07_video/data/ssbd_videos/<video_id>.mp4
    module_07_video/data/ssbd_annotations.csv   (video_id, start, end, category)
    module_07_video/data/download_report.csv    (which videos are still online)
"""
import argparse
import csv
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATEGORIES = {"armflapping", "headbanging", "spinning"}


def parse_time(text: str):
    """'18:24' -> (18, 24) seconds. Also accepts '0018:0024' or '1:05-1:20' styles."""
    parts = re.split(r"[-–]", text.strip()) if "-" in text or "–" in text else text.strip().split(":")
    if len(parts) == 2 and all(re.fullmatch(r"\d+", p.strip()) for p in parts):
        return float(parts[0]), float(parts[1])
    if len(parts) == 2:                       # '1:05-1:20' style
        def mmss(s):
            m, sec = s.strip().split(":")
            return int(m) * 60 + float(sec)
        return mmss(parts[0]), mmss(parts[1])
    raise ValueError(f"Unknown time format: {text!r}")


def read_annotations(ann_folder: Path):
    videos, rows = [], []
    for xml in sorted(ann_folder.glob("*.xml")):
        root = ET.parse(xml).getroot()
        vid = root.get("id") or xml.stem
        url = (root.findtext("url") or "").strip()
        videos.append((vid, url))
        for b in root.iter("behaviour"):
            cat = (b.findtext("category") or "").strip().lower().replace(" ", "")
            if cat not in CATEGORIES:
                print(f"  skipping unknown category {cat!r} in {xml.name}")
                continue
            try:
                s, e = parse_time(b.findtext("time") or "")
            except ValueError as err:
                print(f"  {xml.name}: {err}")
                continue
            if e > s:
                rows.append((vid, s, e, cat))
    return videos, rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ann_folder", required=True, nargs="+",
                    help="folder(s) with the *.xml files, e.g. SSBD Annotations and SSBD+ actions")
    ap.add_argument("--out", default=str(HERE / "data"))
    ap.add_argument("--skip_download", action="store_true")
    ap.add_argument("--cookies_from_browser", default=None,
                    help="e.g. edge, firefox or chrome – helps with 'Please sign in' errors "
                         "(close that browser first)")
    args = ap.parse_args()

    out = Path(args.out)
    vid_dir = out / "ssbd_videos"
    vid_dir.mkdir(parents=True, exist_ok=True)

    videos, rows = [], []
    for folder in args.ann_folder:
        if not list(Path(folder).glob("*.xml")):
            raise SystemExit(f"No .xml files in {folder} – check the path.")
        v, r = read_annotations(Path(folder))
        print(f"{folder}: {len(v)} videos")
        videos += v
        rows += r
    ids = [v for v, _ in videos]
    if len(ids) != len(set(ids)):
        raise SystemExit("Two annotation files have the same video id – check the folders.")
    print(f"{len(videos)} annotated videos, {len(rows)} behaviour segments")
    with open(out / "ssbd_annotations.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["video_id", "start", "end", "category"])
        w.writerows(rows)

    report = []
    for vid, url in videos:
        existing = [p for p in vid_dir.glob(f"{vid}.*") if p.suffix in (".mp4", ".webm", ".mkv")]
        if existing:
            report.append((vid, url, "ok (already downloaded)"))
            continue
        if args.skip_download or not url:
            report.append((vid, url, "skipped"))
            continue
        print(f"Downloading {vid} ...")
        # VIDEO ONLY (sound is not needed for pose estimation, and video-only needs no ffmpeg).
        # Prefer <= 480p, which is plenty for pose estimation and quick to download.
        cmd = [sys.executable, "-m", "yt_dlp", "-q", "--no-warnings", "--no-playlist",
               "-f", "bv*[height<=480]/bv*/b",
               "-S", "res:480,ext:mp4",
               "-o", str(vid_dir / f"{vid}.%(ext)s"), url]
        if args.cookies_from_browser:
            cmd[3:3] = ["--cookies-from-browser", args.cookies_from_browser]
        r = subprocess.run(cmd, capture_output=True, text=True)
        got = [p for p in vid_dir.glob(f"{vid}.*") if p.suffix in (".mp4", ".webm", ".mkv")]
        status = "ok" if r.returncode == 0 and got else \
            "unavailable: " + (r.stderr.strip().splitlines() or ["error"])[-1][:120]
        print("  ", status)
        report.append((vid, url, status))

    with open(out / "download_report.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["video_id", "url", "status"])
        w.writerows(report)
    ok = sum(r[2].startswith("ok") for r in report)
    print(f"\nDownloaded {ok} / {len(videos)} videos (some YouTube links are no longer online).")
    print("Next: python module_07_video/extract_keypoints.py")


if __name__ == "__main__":
    main()
