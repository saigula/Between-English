"""CLI entrypoint for A/B TTS testing, cast auditioning, and 270-article batch synthesis."""

import argparse
from pathlib import Path

from .batch_runner import run_ab_test, run_audition, run_batch
from .config import AUDITION_IDS, DEFAULT_ALIGN_MODEL, DEFAULT_TTS_MODEL


def main() -> None:
    parser = argparse.ArgumentParser(description="Between Listening Gemini-TTS & Forced Alignment CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    ab = sub.add_parser("ab-test", help="Run the 3-article x 2-voice A/B listening test.")
    ab.add_argument("--tts-model", default=DEFAULT_TTS_MODEL)
    ab.add_argument("--align-model", default=DEFAULT_ALIGN_MODEL)
    ab.add_argument("--force", action="store_true", help="Regenerate even if cached.")

    aud = sub.add_parser("audition", help="Synthesize new-cast audition samples into tts_ab_test.")
    aud.add_argument("--ids", nargs="*", default=list(AUDITION_IDS))
    aud.add_argument("--tts-model", default=DEFAULT_TTS_MODEL)
    aud.add_argument("--align-model", default=DEFAULT_ALIGN_MODEL)
    aud.add_argument("--force", action="store_true")

    batch = sub.add_parser("batch", help="Batch synthesize full 270-article library with resume.")
    batch.add_argument("--out-dir", type=Path, required=True)
    batch.add_argument("--voice", default="auto", help="Use 'auto' for 15-voice category cast, or a voice name.")
    batch.add_argument("--tts-model", default=DEFAULT_TTS_MODEL)
    batch.add_argument("--align-model", default=DEFAULT_ALIGN_MODEL)
    batch.add_argument("--workers", type=int, default=2)
    batch.add_argument("--ids", nargs="*", help="Optional subset of article IDs (e.g. C01-01 C07-30).")
    batch.add_argument("--categories", nargs="*", help="Optional category prefixes (e.g. C04 C05).")
    batch.add_argument("--force", action="store_true")

    args = parser.parse_args()
    if args.command == "ab-test":
        run_ab_test(tts_model=args.tts_model, align_model=args.align_model, force=args.force)
    elif args.command == "audition":
        run_audition(
            article_ids=tuple(args.ids),
            tts_model=args.tts_model,
            align_model=args.align_model,
            force=args.force,
        )
    elif args.command == "batch":
        run_batch(
            out_dir=args.out_dir,
            voice_name=args.voice,
            tts_model=args.tts_model,
            align_model=args.align_model,
            workers=args.workers,
            article_ids=args.ids,
            categories=args.categories,
            force=args.force,
        )


if __name__ == "__main__":
    main()
