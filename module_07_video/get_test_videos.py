"""
Download a small, varied TEST set for the video module from YouTube.

    python get_test_videos.py              # 2 clips per category
    python get_test_videos.py --per 3

Needs: python -m pip install "yt-dlp[default]"   (+ deno, as for the training download)
Videos that are in the training data (SSBD / SSBD+) are skipped automatically, so the
test is honest. Output: test_videos/<category>/<youtube id>.mp4 + test_videos/test_list.csv

IMPORTANT: search results are not labelled by experts. Watch each clip once and correct
the "expected" column in test_list.csv before you use the results.
"""
import argparse
import csv
from pathlib import Path

import yt_dlp

# category -> (YouTube searches, what the app SHOULD report)
CATEGORIES = {
    "normal_play": (["toddler playing with toys at home", "toddler playing with blocks on floor"],
                    "no repetitive-movement flag"),
    "normal_name_response": (["baby turns when name called", "toddler responds to name test"],
                             "no repetitive-movement flag; looks at camera"),
    "armflapping": (["child hand flapping stimming", "toddler arm flapping autism"],
                    "arm flapping episode(s)"),
    "spinning": (["autistic child spinning stim", "child spinning in circles autism"],
                 "spinning episode(s)"),
    "headbanging": (["child head banging autism", "toddler head banging behaviour"],
                    "head banging episode(s)"),
    "not_a_child": (["empty living room video", "cat playing with toy"],
                    "rejected: no child found"),
}

TRAIN_IDS = {'-rC-ab0nzxY', '0Vk9itex_ds', '0tqAjbj1oTU', '1vRklwIBC28', '2AS14wxMB-A', '3BQvkkTN3Sk', '3Colcv5Xlc0', '3Oh_Lmehb6c', '5BVFjqo0FUY', '5MS6VZwZDi0', '5Ps9iE8mPqY', '5WTHMIJ_61I', '5sgfS0SSh8o', '5uHpyZdRyd8', '6sR-8llWl_s', '81BdRQm-rhw', '87PRdLsoWdQ', '8R1MfXoI3mo', '8SrUO-NdSZU', '8vFUIFEfRpA', '9KwQySRpDno', '9zOrUA7Kn4o', 'AGmXuSY4gx0', 'AQ-jO6O5gow', 'ATEeZfcn3_s', 'AXghcX_Bjac', 'AbieKDKqkto', 'B9hYEIjsHDA', 'BP0B2ydflMc', 'BUAFdqrw4fA', 'BtVCCH5KOdM', 'C_O8vyrSt0Q', 'DrIcscvrlEQ', 'EE-p8Q7AW3Q', 'FuiJ8ZRMDEQ', 'Gt-WMpTP7IE', 'HrHC3zoUvRs', 'I2rfPPinMHk', 'I38WtUMuQwM', 'I7fdv1q9-m8', 'JEYWjVZRzxk', 'JM8BHjJTSFM', 'Lex0gIMd73g', 'Lw-MsQ2k6ZQ', 'MOt-6FAEP_g', 'NDcUGYlTy_4', 'Nqw8E9Nihsg', 'Nxgk374ybVs', 'OB8Gl2su7BM', 'Pa-pdBF4FFA', 'Pqd9Vu-juPI', 'SOc13pnf-Dc', 'T9rbit_oiJA', 'TH5mlAhdw00', 'TVMWW9SejgI', 'UxpQpWzhOx0', 'VAMZwnfAHyY', 'VOs7PZ3lu7Q', 'VxK45NHvHTg', 'WHG4dXC8BfI', 'WLtorzPESbc', 'WRGUUOZ5_wA', 'WcsZ9eMQ5Zs', 'Z2kfvB4lv7A', 'ZHJr17Q4384', 'ZuefidtDUrU', '_M8YkVVb5dg', 'a5BuwkqtIa0', 'aNaC46cUOJo', 'arn5UCMLlBo', 'bbBtC7vAyow', 'cxqsde-6V-c', 'dDv7KyeWKdg', 'eVP9wN1Fqi8', 'ehlLfMossUY', 'fTYwGMuLDM4', 'fb4aG3m88Co', 'gKED6S0eGYA', 'hKf-IwHM6TI', 'hX3sIO2wc1s', 'iDuAugAykcc', 'k9MJ4pDQQ74', 'kFuxwAufWvQ', 'mV65hpL_upw', 'mnBWOI4LuKw', 'nGoMpqcYcOg', 'nwLp0k1xa0o', 'nyFKmKbwEUo', 'oukupxRUA84', 'pgj_LKf6jL4', 'pz1nIbRWb2M', 'pzPhXbGEpSo', 'rVoQLYmLms4', 'sAgAvYT3D8s', 'scM9g0LExJA', 'uNpUNkjNreg', 'uWgI1w2fQhs', 'viYTRGtxDfs', 'vtVnrV_jog0', 'w96PxUcoo58', 'wu5fgT-LkHs', 'wxDzCOyhFXM', 'xeKKMkVgNPU', 'yCaymsrcNwA', 'yMgx2lVjf5I', 'yiEo7Kg1ngY', 'yrWCvbquAk8', 'zuoD4tEtYyk'}

MIN_S, MAX_S = 15, 240        # short clips only (15 s - 4 min)


def candidates(query, n=15):
    opts = {"quiet": True, "extract_flat": True, "skip_download": True}
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(f"ytsearch{n}:{query}", download=False)
    for e in info.get("entries") or []:
        d = e.get("duration") or 0
        if e.get("id") and e["id"] not in TRAIN_IDS and MIN_S <= d <= MAX_S:
            yield e


def download(video_id, folder):
    opts = {
        "quiet": True,
        "outtmpl": str(folder / "%(id)s.%(ext)s"),
        # video only is enough (no audio needed) and avoids merging problems
        "format": "bv*[height<=480][ext=mp4]/bv*[height<=480]/bv*/b",
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download([f"https://www.youtube.com/watch?v={video_id}"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per", type=int, default=2, help="clips per category")
    ap.add_argument("--out", default="test_videos")
    a = ap.parse_args()
    out = Path(a.out)
    rows, used = [], set()
    for cat, (queries, expected) in CATEGORIES.items():
        folder = out / cat
        folder.mkdir(parents=True, exist_ok=True)
        got = 0
        for q in queries:
            for e in candidates(q):
                if got >= a.per:
                    break
                if e["id"] in used:
                    continue
                try:
                    download(e["id"], folder)
                except Exception as ex:
                    print(f"  skip {e['id']}: {ex}")
                    continue
                used.add(e["id"])
                got += 1
                rows.append({"category": cat, "file": f"{cat}/{e['id']}.mp4",
                             "title": e.get("title", ""), "seconds": e.get("duration"),
                             "url": f"https://www.youtube.com/watch?v={e['id']}",
                             "expected": expected})
                print(f"[{cat}] {e['id']}  {e.get('duration')} s  {e.get('title', '')[:60]}")
            if got >= a.per:
                break
        if got < a.per:
            print(f"[{cat}] only found {got} clip(s)")
    with open(out / "test_list.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["category", "file", "title", "seconds", "url", "expected"])
        w.writeheader()
        w.writerows(rows)
    print(f"\n{len(rows)} videos in {out.resolve()}  ->  check them, then see test_list.csv")


if __name__ == "__main__":
    main()
