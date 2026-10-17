#!/usr/bin/env python3
"""Audio candidate scorecard: objective technical checks for speech recordings.

Development tool only (ffmpeg + numpy). It measures *technical* quality so that
candidate recordings can be compared before any human listening. It does NOT
judge performance quality, accent suitability, or rights; those need a human
(see docs in the project notes). Thresholds below are heuristics for read speech
and should be calibrated against recordings you actually like.

Usage:
  python3 pipeline/audio_scorecard.py FILE [FILE...] [--json out.json] [--md out.md]
  python3 pipeline/audio_scorecard.py --repo-baseline      # score the 17 bundled files
"""
import argparse, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SR = 16000
FRAME_S = 0.05
ROOT = Path(__file__).resolve().parents[1]

# (warn, fail) thresholds. "higher_is_worse" metrics flip the comparison.
THRESHOLDS = {
    "noise_floor_db": {"warn": -50.0, "fail": -42.0, "higher_is_worse": True},
    "snr_est_db": {"warn": 35.0, "fail": 25.0, "higher_is_worse": False},
    "true_peak_dbfs": {"warn": -1.0, "fail": -0.1, "higher_is_worse": True},
    "clipped_fraction": {"warn": 1e-5, "fail": 1e-4, "higher_is_worse": True},
    "lra_lu": {"warn": 12.0, "fail": 16.0, "higher_is_worse": True},
}


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, check=True, **kw)


def probe(path):
    out = run(["ffprobe", "-v", "error", "-show_entries",
               "format=duration,bit_rate:stream=codec_name,channels,sample_rate",
               "-of", "json", str(path)]).stdout
    data = json.loads(out)
    stream = data["streams"][0]
    return {
        "duration_s": round(float(data["format"]["duration"]), 2),
        "bit_rate_kbps": round(int(data["format"].get("bit_rate", 0)) / 1000),
        "codec": stream["codec_name"],
        "channels": int(stream["channels"]),
        "sample_rate": int(stream["sample_rate"]),
    }


def ebur128(path):
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
         "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True)
    text = proc.stderr.split("Summary:")[-1]
    def grab(pattern):
        m = re.search(pattern, text)
        return float(m.group(1)) if m else None
    return {
        "integrated_lufs": grab(r"I:\s+(-?[\d.]+) LUFS"),
        "lra_lu": grab(r"LRA:\s+([\d.]+) LU"),
        "true_peak_dbfs": grab(r"Peak:\s+(-?[\d.]+) dBFS"),
    }


def frame_stats(path):
    raw = run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR),
               "-f", "s16le", "-"]).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    n = int(SR * FRAME_S)
    frames = len(x) // n
    x = x[: frames * n].reshape(frames, n)
    db = 20 * np.log10(np.sqrt((x ** 2).mean(axis=1)) + 1e-9)
    floor = float(np.percentile(db, 10))
    speech_level = float(np.percentile(db, 90))
    speech = db > floor + 10
    # pause runs longer than 0.3 s
    pauses, run_len = [], 0
    for is_speech in speech:
        if is_speech:
            if run_len * FRAME_S >= 0.3:
                pauses.append(run_len * FRAME_S)
            run_len = 0
        else:
            run_len += 1
    if run_len * FRAME_S >= 0.3:
        pauses.append(run_len * FRAME_S)
    clipped = float((np.abs(x) >= 0.999).mean())
    return {
        "noise_floor_db": round(floor, 1),
        "speech_level_db": round(speech_level, 1),
        "snr_est_db": round(speech_level - floor, 1),
        "speech_ratio": round(float(speech.mean()), 3),
        "pauses_ge_0_3s": len(pauses),
        "pauses_ge_2s": int(sum(p >= 2.0 for p in pauses)),
        "median_pause_s": round(float(np.median(pauses)), 2) if pauses else 0.0,
        "clipped_fraction": clipped,
        "dc_offset": round(float(x.mean()), 5),
    }


def grade(metrics):
    notes, fails, warns = [], 0, 0
    for key, rule in THRESHOLDS.items():
        value = metrics.get(key)
        if value is None:
            continue
        worse = (lambda v, t: v > t) if rule["higher_is_worse"] else (lambda v, t: v < t)
        if worse(value, rule["fail"]):
            fails += 1
            notes.append(f"{key}={value} (fail)")
        elif worse(value, rule["warn"]):
            warns += 1
            notes.append(f"{key}={value} (warn)")
    letter = "C" if fails else ("B" if warns else "A")
    return letter, notes


def score_file(path):
    path = Path(path)
    metrics = {"file": path.name, **probe(path), **ebur128(path), **frame_stats(path)}
    metrics["grade"], metrics["notes"] = grade(metrics)
    return metrics


def articulation_wpm(chapter_id, chapters, timings):
    """Words per minute over anchored paragraphs only (excludes gaps between paragraphs)."""
    paragraphs = chapters[chapter_id]["paragraphs"]
    words = seconds = 0
    for text, anchor in zip(paragraphs, timings[chapter_id]["paragraphs"]):
        if anchor:
            words += len(re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text))
            seconds += anchor["end"] - anchor["start"]
    return round(words / seconds * 60, 1) if seconds else None


def to_markdown(rows, title):
    cols = [("file", "文件"), ("duration_s", "時長(s)"), ("sample_rate", "採樣率"),
            ("channels", "聲道"), ("integrated_lufs", "響度LUFS"), ("lra_lu", "LRA"),
            ("true_peak_dbfs", "真峰值dBFS"), ("noise_floor_db", "底噪dB"),
            ("snr_est_db", "信噪估計dB"), ("pauses_ge_2s", "≥2s停頓"),
            ("clipped_fraction", "削波比例"), ("wpm", "語速wpm"), ("grade", "評級")]
    cols = [c for c in cols if any(c[0] in r for r in rows)]
    lines = [f"# {title}", "",
             "| " + " | ".join(c[1] for c in cols) + " |",
             "|" + "|".join("---" for _ in cols) + "|"]
    for r in rows:
        cells = []
        for key, _ in cols:
            v = r.get(key, "")
            cells.append(f"{v:.1e}" if key == "clipped_fraction" and isinstance(v, float) and v else str(v))
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="*")
    ap.add_argument("--json")
    ap.add_argument("--md")
    ap.add_argument("--repo-baseline", action="store_true")
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()

    files = [Path(f) for f in args.files]
    chapters = timings = None
    if args.repo_baseline:
        chapters = {c["id"]: c for c in json.load(open(ROOT / "data/chapters.json"))}
        timings = json.load(open(ROOT / "data/timings.json"))
        files = [ROOT / c["audio"] for c in chapters.values()]
    if not files:
        ap.error("no input files")

    with ThreadPoolExecutor(args.workers) as pool:
        rows = list(pool.map(score_file, files))
    if chapters:
        for row, cid in zip(rows, chapters):
            row["chapter"] = cid
            row["wpm"] = articulation_wpm(cid, chapters, timings)
    if args.json:
        Path(args.json).write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    md = to_markdown(rows, "Audio scorecard")
    if args.md:
        Path(args.md).write_text(md)
    print(md)
    for row in rows:
        if row["notes"]:
            print(f"- {row['file']}: " + "; ".join(row["notes"]))


if __name__ == "__main__":
    sys.exit(main())
