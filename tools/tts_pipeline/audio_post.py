"""FFmpeg loudness normalization (-16 LUFS) and 192 kbps MP3 encoding."""

import json
import re
import shutil
import subprocess
from pathlib import Path

from .config import MP3_BITRATE, SAMPLE_RATE, TARGET_LRA, TARGET_LUFS, TARGET_TP


def _require_ffmpeg() -> str:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg not found in PATH. Install via: brew install ffmpeg")
    return ffmpeg


def normalize_to_mp3(input_wav: Path, output_mp3: Path) -> dict:
    """Two-pass EBU R128 loudness normalization to -16 LUFS and 192 kbps MP3."""
    ffmpeg = _require_ffmpeg()
    output_mp3.parent.mkdir(parents=True, exist_ok=True)

    # Pass 1: measure integrated loudness, true peak, and LRA.
    measure_filter = (
        f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json"
    )
    pass1 = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-y",
            "-i",
            str(input_wav),
            "-af",
            measure_filter,
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    json_match = re.search(r"\{\s*\"input_i\"[\s\S]*?\}", pass1.stderr)
    if not json_match:
        raise RuntimeError("Failed to parse loudnorm pass-1 measurements from ffmpeg.")
    stats = json.loads(json_match.group(0))

    # Pass 2: apply linear normalization with measured offsets and encode 192 kbps MP3.
    apply_filter = (
        f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    tmp_mp3 = output_mp3.with_suffix(".tmp.mp3")
    subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-y",
            "-i",
            str(input_wav),
            "-af",
            apply_filter,
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-c:a",
            "libmp3lame",
            "-b:a",
            MP3_BITRATE,
            str(tmp_mp3),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    tmp_mp3.replace(output_mp3)

    # Probe final duration via ffprobe.
    ffprobe = shutil.which("ffprobe") or "ffprobe"
    probe = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(output_mp3),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    duration_s = float(json.loads(probe.stdout)["format"]["duration"])
    return {
        "duration_ms": int(round(duration_s * 1000)),
        "input_lufs": float(stats["input_i"]),
        "target_lufs": TARGET_LUFS,
        "bitrate": MP3_BITRATE,
    }
