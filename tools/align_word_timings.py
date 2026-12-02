"""Run Sherpa-ONNX/MFA forced alignment on the shipped audio and sentence text."""

from argparse import ArgumentParser
from concurrent.futures import ProcessPoolExecutor
from hashlib import file_digest, sha256
from pathlib import Path
import json
import math
import subprocess
import tempfile
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_RATE = 16_000
MODEL = "english-mfa-v2.2.1"
ALIGNER = None
METHOD = None
MODEL_SHA256 = "2d198562577b59a0943e40c07d8efed745ac803a04152b41f6679f97b2c82fba"
APOSTROPHES = str.maketrans("’‐‑", "'--")

# Make the generator and the offline renderer use the exact same token boundaries.
TOKENIZE = """
import fs from 'node:fs';
import { timingWords } from './src/domain/word-timings.js';
const timing = JSON.parse(fs.readFileSync('data/timings.json', 'utf8'));
console.log(JSON.stringify(Object.fromEntries(
  Object.entries(timing).map(([id, entry]) => [
    id, entry.sentences.map(({text}) => timingWords(text).map(({w}) => w)),
  ]),
)));
"""


def digest(path):
    with path.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def normalize(word):
    return unicodedata.normalize("NFC", word.lower().translate(APOSTROPHES))


def worker_init(model_dir):
    import sherpa_onnx

    global ALIGNER, METHOD
    config = sherpa_onnx.ForcedAlignerConfig()
    config.model_dir = str(model_dir)
    config.lexicon = str(model_dir / "lexicon.txt")
    ALIGNER = sherpa_onnx.ForcedAligner(config)
    METHOD = f"Sherpa-ONNX {sherpa_onnx.__version__} MFA forced alignment"


def align_sentence(audio, sentence, words, *, wide=False, context_ms=0):
    if not words:
        return []
    start = sentence["start"]
    end = sentence["end"]
    context = context_ms * (SAMPLE_RATE // 1000)
    first = max(0, round(start * SAMPLE_RATE) - context)
    stop = min(len(audio), round(end * SAMPLE_RATE) + context)
    if stop <= first:
        return []
    expected = [normalize(word) for word in words]
    stream = ALIGNER.create_stream()
    if wide:
        stream.set_option("beam", "22")
        stream.set_option("retry_beam", "75")
    stream.accept_waveform(SAMPLE_RATE, audio[first:stop])
    try:
        result = ALIGNER.compute(stream, " ".join(expected))
    except RuntimeError as error:
        if str(error) != "ForcedAligner: alignment failed":
            raise
        return []
    tier = next((tier for tier in result.tiers if tier.name == "words"), None)
    intervals = [interval for interval in tier.intervals if interval.text] if tier else []
    if [normalize(interval.text) for interval in intervals] != expected:
        return []

    output = []
    previous = start
    offset = first / SAMPLE_RATE
    for word, interval in zip(words, intervals, strict=True):
        word_start = round(offset + interval.start, 5)
        word_end = round(offset + interval.end, 5)
        if not (math.isfinite(word_start) and math.isfinite(word_end)
                and previous <= word_start < word_end <= end):
            return []
        output.append({"w": word, "start": word_start, "end": word_end})
        previous = word_end
    return output


def align_chapter(task):
    import numpy as np

    chapter, timing, words = task
    path = ROOT / chapter["audio"]
    audio_hash = digest(path)
    text_hash = sha256(json.dumps(chapter["paragraphs"], ensure_ascii=False).encode()).hexdigest()
    if audio_hash != timing["audioSha256"] or text_hash != timing["textSha256"]:
        raise ValueError(f"{chapter['id']}: source hashes do not match the sentence timings")

    audio = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SAMPLE_RATE),
        "-f", "f32le", "pipe:1",
    ]), dtype="<f4")
    sentence_words = [
        (align_sentence(audio, sentence, source_words)
         or align_sentence(audio, sentence, source_words, wide=True)
         or align_sentence(audio, sentence, source_words, wide=True, context_ms=150))
        for sentence, source_words in zip(timing["sentences"], words, strict=True)
    ]
    missing = [i for i, row in enumerate(sentence_words) if not row and words[i]]
    return chapter["id"], {
        "method": METHOD,
        "model": MODEL,
        "humanReviewed": False,
        "audioSha256": audio_hash,
        "textSha256": text_hash,
        "sentences": sentence_words,
    }, missing


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, required=True, help=f"Extracted {MODEL}")
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--output", type=Path, default=ROOT / "data/word-timings.json")
    args = parser.parse_args()
    model_dir = args.model_dir.resolve()
    if args.workers < 1:
        parser.error("--workers must be positive")
    if digest(model_dir / "final.alimdl") != MODEL_SHA256:
        parser.error(f"--model-dir must contain the published {MODEL} acoustic model")

    chapters = json.loads((ROOT / "data/chapters.json").read_text())
    timings = json.loads((ROOT / "data/timings.json").read_text())
    tokens = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", TOKENIZE], cwd=ROOT))
    tasks = [(chapter, timings[chapter["id"]], tokens[chapter["id"]]) for chapter in chapters]
    output = {}
    missing_count = 0
    with ProcessPoolExecutor(max_workers=args.workers, initializer=worker_init, initargs=(model_dir,)) as pool:
        for id_, entry, missing in pool.map(align_chapter, tasks):
            output[id_] = entry
            missing_count += len(missing)
            print(f"{len(output)}/{len(tasks)} {id_} · {len(entry['sentences'])} sentences · unavailable: {missing}", flush=True)

    destination = args.output.resolve()
    with tempfile.NamedTemporaryFile("w", dir=destination.parent, encoding="utf-8", delete=False) as handle:
        pending = Path(handle.name)
        try:
            rows = [f"  {json.dumps(id_)}: {json.dumps(entry, ensure_ascii=False, separators=(',', ':'))}"
                    for id_, entry in output.items()]
            handle.write("{\n" + ",\n".join(rows) + "\n}\n")
            handle.close()
            pending.replace(destination)
        finally:
            pending.unlink(missing_ok=True)
    print(f"Wrote {len(output)} chapters to {destination}. {missing_count} sentences fall back to estimates.")


if __name__ == "__main__":
    main()
