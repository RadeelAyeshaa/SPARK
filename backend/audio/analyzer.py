"""
SPARK – Module 4: Speech analysis.

Works on the same recording as the video module (the sound track of the play video):

  FE-1  Extract the audio (ffmpeg -> 16 kHz mono).
  FE-2  Transcribe with OpenAI Whisper (faster-whisper implementation, runs on a laptop CPU).
  FE-3  Vocabulary: number of different words the child said.
  FE-4  Average utterance length (mean length of utterance in words, MLU).
  FE-5  Fluency: fillers (um, uh), repeated words, broken-off words.
  FE-6  Acoustics with Librosa: pitch range, speech rate (words per minute), volume variability.
  FE-7  Whether the child vocalises at all, and total speaking time (babble counts too).

Child vs parent voice
  The parent also talks in the video. Speech is split by voice pitch: children aged 1-3 speak at
  about 300-450 Hz, adults at about 85-255 Hz. When the parent pressed "I called the name", we know
  the parent was speaking at that moment, so their own pitch is measured there and the threshold is
  set above it. This is an estimate (a parent using a very high "baby voice" can be mistaken for the
  child) and is reported as such.

Results are compared with simple age expectations (CDC developmental milestones, 2022). These are
screening heuristics for a short video, not clinical cut-offs: a child says far fewer words in
2-3 minutes than they know.
"""
from __future__ import annotations

import logging
import os
import re
import subprocess
import time

import numpy as np

logger = logging.getLogger(__name__)

SR = 16000
HOP = 320                         # 20 ms pitch frames
FRAME = 1024
CHILD_F0_DEFAULT = 280.0          # Hz: above = child voice (if the parent's pitch is unknown)
CHILD_F0_MIN, CHILD_F0_MAX = 250.0, 340.0
MIN_EVENT = 0.2                   # s: shortest sound counted as a vocalisation
MERGE_GAP = 0.3                   # s: sounds closer than this are one vocalisation
MIN_AUDIO_SECONDS = 3           # shortest sound track we analyse at all
AGE_CHECK_SECONDS = 15          # shorter recordings are measured but not compared with age expectations

FILLERS = {"um", "uh", "er", "erm", "ah", "hmm", "mm", "uhm", "eh"}
HALLUCINATIONS = {"thank you", "thanks for watching", "thank you for watching", "subscribe",
                  "please subscribe", "bye", "you"}

DISCLAIMER = ("Speech observations come from one short recording and are a screening aid only. "
              "Children usually say far fewer words in a few minutes than they know, and background "
              "noise or the parent's voice can affect the measurements.")


# ---------------------------------------------------------------------- audio
def ffmpeg_exe() -> str:
    try:
        import imageio_ffmpeg                       # bundled ffmpeg, works on Windows without setup
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def load_audio(path: str, max_seconds: float = 330) -> np.ndarray | None:
    """Any video/audio file -> float32 mono 16 kHz. Returns None if the file has no sound track."""
    cmd = [ffmpeg_exe(), "-nostdin", "-v", "error", "-i", path, "-t", str(max_seconds),
           "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    proc = subprocess.run(cmd, capture_output=True)
    if proc.returncode != 0 and not proc.stdout:
        err = proc.stderr.decode(errors="ignore")
        if "does not contain any stream" in err or "matches no streams" in err \
                or "Output file is empty" in err or "no streams" in err.lower():
            return None
        raise RuntimeError(f"Could not read the audio: {err.strip()[:300]}")
    return np.frombuffer(proc.stdout, dtype=np.float32).copy()


def norm_word(w: str) -> str:
    return re.sub(r"[^\w']+", "", w.lower()).strip("'")


def events_from_mask(mask: np.ndarray, hop_s: float) -> list[tuple[float, float]]:
    """Frames -> (start, end) seconds, merging short gaps and dropping very short blips."""
    ev, start = [], None
    for i, m in enumerate(np.append(mask, False)):
        if m and start is None:
            start = i
        elif not m and start is not None:
            ev.append([start * hop_s, i * hop_s])
            start = None
    merged = []
    for s, e in ev:
        if merged and s - merged[-1][1] < MERGE_GAP:
            merged[-1][1] = e
        else:
            merged.append([s, e])
    return [(s, e) for s, e in merged if e - s >= MIN_EVENT]


# ---------------------------------------------------------------------- analyzer
class SpeechAnalyzer:
    def __init__(self, model_size: str | None = None):
        from faster_whisper import WhisperModel
        self.model_size = model_size or os.getenv("SPARK_WHISPER_MODEL", "base")
        self.whisper = WhisperModel(self.model_size, device="cpu", compute_type="int8")

    # ------------------------------------------------------------------ main
    def analyze(self, path: str, child_age_months: int | None = None,
                name_calls: list[float] | None = None) -> dict:
        t0 = time.time()
        timing = {}
        audio = load_audio(path)
        if audio is None or len(audio) == 0:
            return self._not_measured(
                "This video has no sound track, so speech could not be analysed. If you recorded it, "
                "check that the microphone was allowed. Videos downloaded without sound can't be used "
                "for this part.", 0.0, t0, reason="no_audio_track")
        seconds = len(audio) / SR
        if seconds < MIN_AUDIO_SECONDS:
            return self._not_measured("The recording is too short to analyse speech (under 3 seconds).",
                                      seconds, t0, reason="too_short")
        peak = float(np.percentile(np.abs(audio), 99.9))
        if peak < 0.005:
            return self._not_measured(
                "The sound track is silent, so speech could not be analysed. Check that the microphone "
                "is switched on and not muted.", seconds, t0, reason="silent")
        audio = (audio / peak * 0.5).clip(-1, 1).astype(np.float32)    # same loudness for every phone/mic

        # pitch + voicing for every 20 ms frame
        import librosa
        f0, voiced, vprob = librosa.pyin(audio, fmin=70, fmax=700, sr=SR,
                                         frame_length=FRAME, hop_length=HOP)
        rms = librosa.feature.rms(y=audio, frame_length=FRAME, hop_length=HOP)[0][:len(f0)]
        hop_s = HOP / SR
        timing["pitch"] = round(time.time() - t0, 1)

        loud = rms > max(0.01, np.percentile(rms, 30) * 2)
        voiced = voiced & loud & (vprob > 0.5)
        threshold, adult_f0 = self._child_threshold(f0, voiced, name_calls or [], hop_s)
        child_frames = voiced & (f0 >= threshold)
        adult_frames = voiced & (f0 < threshold)

        # Whisper transcript with word timings
        t1 = time.time()
        segments, info = self.whisper.transcribe(
            audio, beam_size=1, word_timestamps=True, vad_filter=True,
            condition_on_previous_text=False, temperature=0.0)
        utterances = []
        for seg in segments:
            text = seg.text.strip()
            if not text or seg.no_speech_prob > 0.6 or seg.avg_logprob < -1.0:
                continue
            if norm_word(text.replace(" ", "")) in {norm_word(h.replace(" ", "")) for h in HALLUCINATIONS}:
                continue
            words = [w for w in (seg.words or []) if norm_word(w.word)]
            speaker = self._speaker(seg.start, seg.end, f0, voiced, threshold, hop_s)
            utterances.append({"start": round(seg.start, 1), "end": round(seg.end, 1), "text": text,
                               "speaker": speaker,
                               "words": [norm_word(w.word) for w in words],
                               "raw_words": [w.word.strip() for w in words]})
        timing["transcription"] = round(time.time() - t1, 1)

        child_utts = [u for u in utterances if u["speaker"] == "child"]
        result = {
            "measured": True,
            "language": getattr(info, "language", None),
            "audio_seconds": round(seconds, 1),
            "child_speech": self._vocal_stats(child_frames, hop_s, seconds),
            "words": self._word_stats(child_utts),
            "fluency": self._fluency(child_utts),
            "acoustics": self._acoustics(f0, rms, child_frames, child_utts),
            "parent_speech_seconds": round(float(adult_frames.sum() * hop_s), 1),
            "transcript": [{k: u[k] for k in ("start", "end", "text", "speaker")} for u in utterances],
            "speaker_split": {
                "method": "Voice pitch (pYIN). Child = above the threshold; threshold set above the "
                          "parent's own pitch measured at the name calls when available.",
                "child_pitch_threshold_hz": round(threshold),
                "parent_pitch_hz": None if adult_f0 is None else round(adult_f0),
            },
        }
        result.update(self._age_check(result, child_age_months))

        notes = []
        if seconds >= AGE_CHECK_SECONDS and result["parent_speech_seconds"] < 3 \
                and result["child_speech"]["speaking_seconds"] < 3:
            notes.append("Very little speech was heard. Talk and play with your child during the video.")
        if adult_f0 is None:
            notes.append("The parent's voice could not be measured at a name call, so a standard pitch "
                         "threshold was used to tell child and parent apart.")
        if seconds < AGE_CHECK_SECONDS:
            notes.append("Short recording: speech was measured, but not compared with age expectations "
                         "(that needs at least 15 seconds).")
        timing["total"] = round(time.time() - t0, 1)
        result["quality"] = {"notes": notes, "processing_seconds": timing["total"], "timing_seconds": timing}
        result["models"] = {"transcription": f"OpenAI Whisper '{self.model_size}' (faster-whisper)",
                            "pitch": "pYIN (Librosa)"}
        result["disclaimer"] = DISCLAIMER
        print(f"[speech] {seconds:.0f} s audio in {timing['total']} s  {timing}")
        return result

    # ------------------------------------------------------------------ parts
    @staticmethod
    def _not_measured(note, seconds, t0, reason="not_measured"):
        print(f"[speech] not measured: {reason} ({seconds:.1f} s audio)")
        return {"measured": False, "reason": reason, "note": note, "audio_seconds": round(seconds, 1), "flags": [],
                "checks_measured": 0, "quality": {"notes": [], "processing_seconds": round(time.time() - t0, 1)},
                "disclaimer": DISCLAIMER}

    @staticmethod
    def _child_threshold(f0, voiced, name_calls, hop_s):
        """Use the parent's pitch at the name calls (the parent was speaking then) when available."""
        vals = []
        for c in name_calls:
            a, b = int(max(c - 1.5, 0) / hop_s), int((c + 0.5) / hop_s)
            seg = f0[a:b][voiced[a:b]]
            vals.extend(seg[np.isfinite(seg)].tolist())
        if len(vals) >= 10:
            adult = float(np.median(vals))
            return float(np.clip(adult * 1.25, CHILD_F0_MIN, CHILD_F0_MAX)), adult
        return CHILD_F0_DEFAULT, None

    @staticmethod
    def _speaker(start, end, f0, voiced, threshold, hop_s):
        a, b = int(start / hop_s), int(end / hop_s) + 1
        seg = f0[a:b][voiced[a:b]]
        seg = seg[np.isfinite(seg)]
        if len(seg) < 5:
            return "unknown"
        child_share = float((seg >= threshold).mean())
        return "child" if child_share >= 0.6 else ("parent" if child_share <= 0.4 else "unknown")

    @staticmethod
    def _vocal_stats(child_frames, hop_s, seconds):
        ev = events_from_mask(child_frames, hop_s)
        speak = sum(e - s for s, e in ev)
        return {"vocalises": len(ev) > 0,
                "vocalisations": len(ev),
                "speaking_seconds": round(speak, 1),
                "speaking_percent": round(100 * speak / max(seconds, 1e-6), 1),
                "vocalisations_per_minute": round(len(ev) / max(seconds / 60, 1e-6), 1)}

    @staticmethod
    def _word_stats(child_utts):
        words = [w for u in child_utts for w in u["words"] if w not in FILLERS]
        lengths = [len([w for w in u["words"] if w not in FILLERS]) for u in child_utts]
        lengths = [n for n in lengths if n > 0]
        vocab = sorted(set(words))
        return {"total": len(words),
                "vocabulary": len(vocab),
                "unique_words": vocab[:40],
                "utterances": len(lengths),
                "mlu": round(float(np.mean(lengths)), 2) if lengths else 0.0,
                "longest_utterance": max(lengths) if lengths else 0,
                "two_word_utterances": sum(n >= 2 for n in lengths)}

    @staticmethod
    def _fluency(child_utts):
        fillers = repetitions = false_starts = total = 0
        for u in child_utts:
            ws = u["words"]
            total += len(ws)
            fillers += sum(w in FILLERS for w in ws)
            repetitions += sum(1 for a, b in zip(ws, ws[1:]) if a == b and a not in FILLERS)
            false_starts += sum(1 for w in u["raw_words"] if w.endswith("-") or w.endswith("—"))
        dis = fillers + repetitions + false_starts
        return {"fillers": fillers, "repetitions": repetitions, "false_starts": false_starts,
                "disfluency_percent": round(100 * dis / total, 1) if total else None,
                "note": "Repeating a word (e.g. 'ball ball') is common and normal at this age."}

    @staticmethod
    def _acoustics(f0, rms, child_frames, child_utts):
        p = f0[child_frames]
        p = p[np.isfinite(p)]
        out = {"pitch_median_hz": None, "pitch_min_hz": None, "pitch_max_hz": None,
               "pitch_range_semitones": None, "speech_rate_wpm": None, "volume_variability_db": None}
        if len(p) >= 10:
            lo, hi = np.percentile(p, [5, 95])
            out.update(pitch_median_hz=round(float(np.median(p))), pitch_min_hz=round(float(lo)),
                       pitch_max_hz=round(float(hi)),
                       pitch_range_semitones=round(float(12 * np.log2(hi / lo)), 1))
            db = 20 * np.log10(rms[child_frames] + 1e-6)
            out["volume_variability_db"] = round(float(np.std(db)), 1)
        words = sum(len(u["words"]) for u in child_utts)
        talk = sum(u["end"] - u["start"] for u in child_utts)
        if words and talk > 1:
            out["speech_rate_wpm"] = round(60 * words / talk)
        return out

    @staticmethod
    def _age_check(r, age):
        """Plain-language observations against simple age expectations (CDC milestones, 2022)."""
        v, w = r["child_speech"], r["words"]
        flags, checks = [], 0
        enough_audio = r["audio_seconds"] >= AGE_CHECK_SECONDS

        if enough_audio:                                   # 1. does the child vocalise at all?
            checks += 1
            if not v["vocalises"] or v["speaking_seconds"] < 1:
                flags.append({"area": "vocalising",
                              "text": "Your child made almost no sounds or words during the recording."})

        if age is None:
            expectation = "Child's age unknown, so words were not compared with age expectations."
        elif age < 18:
            expectation = ("At 12–17 months most children babble and many say their first words, "
                           "such as 'mama' or 'dada'.")
        elif age < 24:
            expectation = "By 18 months most children try to say three or more words besides 'mama' and 'dada'."
            if enough_audio and v["vocalises"]:
                checks += 1
                if w["total"] == 0:
                    flags.append({"area": "words", "text": "No clear words were heard in the recording."})
        elif age < 30:
            expectation = "By 24 months most children put two words together, like 'more milk'."
            if enough_audio:
                checks += 1
                if w["two_word_utterances"] == 0 and w["total"] < 5:
                    flags.append({"area": "word_combinations",
                                  "text": "No two-word phrases were heard, and very few words overall."})
        else:
            expectation = ("By 30 months most children say about 50 words and use two or more words "
                           "together, including action words.")
            if enough_audio:
                checks += 1
                if w["two_word_utterances"] == 0 or (w["utterances"] >= 5 and w["mlu"] < 1.5):
                    flags.append({"area": "word_combinations",
                                  "text": f"Mostly single words were heard (average {w['mlu']} words per phrase)."})
        return {"flags": flags, "checks_measured": checks, "age_expectation": expectation,
                "child_age_months": age}