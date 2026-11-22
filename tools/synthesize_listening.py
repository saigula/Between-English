"""Produce the project's English MP3 and sentence SRT pairs during development."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from importlib.metadata import PackageNotFoundError, version
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from align_content import review_records
from import_new_nine import (
    AUDIO, DRAFTS, PUBLISHED_DRAFT_IDS, R, RATE, TOOL, VOICE, cues, manuscript, sentence_timings,
)


def validate(media, subtitles, draft):
    probe = subprocess.run(
        [
            'ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
            'stream=codec_name,sample_rate,channels,bit_rate:format=duration',
            '-of', 'json', str(media),
        ],
        check=True, capture_output=True, text=True,
    )
    info = json.loads(probe.stdout)
    expected = {'codec_name': 'mp3', 'sample_rate': '24000', 'channels': 1, 'bit_rate': '48000'}
    if info['streams'] != [expected]:
        raise ValueError('Expected a 24 kHz, mono, 48 kbps MP3.')
    length = float(info['format']['duration'])
    original_cues = cues(subtitles)
    sentences = sentence_timings(draft['title'], draft['paragraphs'], original_cues)
    if original_cues[0]['start'] < 0 or sentences[-1]['end'] > length:
        raise ValueError('Subtitle timing is outside the MP3.')
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-xerror', '-i', str(media), '-f', 'null', '-'],
        check=True, capture_output=True,
    )
    return length, original_cues[0], sentences


def record_timing(folder, media, subtitles, draft, verified=None):
    length, title, sentences = verified or validate(media, subtitles, draft)
    paragraphs = []
    for sentence in sentences:
        if sentence['paragraph'] == len(paragraphs):
            paragraphs.append({'start': sentence['start'], 'end': sentence['end']})
        else:
            paragraphs[-1]['end'] = sentence['end']
    if len(paragraphs) != len(draft['paragraphs']):
        raise ValueError('Missing a paragraph range.')
    source = folder / 'en-narration.txt'
    output = {
        'id': folder.name[:6].lower(),
        'method': 'edge-tts sentence subtitles (SRT) matched to source words',
        'model': f'{TOOL} {VOICE} {RATE}',
        'source': str(source.relative_to(R)),
        'audio': str(media.relative_to(R)),
        'subtitles': str(subtitles.relative_to(R)),
        'duration': round(length, 3),
        'humanReviewed': False,
        'audioSha256': sha256(media.read_bytes()).hexdigest(),
        'srtSha256': sha256(subtitles.read_bytes()).hexdigest(),
        'textSha256': sha256(json.dumps(draft['paragraphs'], ensure_ascii=False).encode()).hexdigest(),
        'title': title,
        'paragraphs': paragraphs,
        'sentences': sentences,
        'paragraphReviews': review_records(paragraphs),
    }
    target = folder / '时间轴.json'
    if target.exists():
        if json.loads(target.read_text()) != output:
            raise ValueError(f'{target.name} differs from current audio, subtitles or source.')
    else:
        with TemporaryDirectory(prefix='.timing-', dir=folder) as temp:
            staged = Path(temp) / target.name
            staged.write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            target.hardlink_to(staged)
    return f"{output['id'].upper()} {length:.2f}s | {len(sentences)} sentences | paragraph timing"


def render(folder):
    article_id = folder.name[:6]
    media = R / AUDIO / f'{article_id.lower()}.mp3'
    subtitles = media.with_suffix('.srt')
    draft = manuscript(folder)
    if any(re.search(r'[\u3400-\u9fff]', text) for text in [draft['title'], *draft['paragraphs']]):
        raise ValueError('English narration contains Chinese text.')
    if media.exists() and subtitles.exists():
        if article_id not in PUBLISHED_DRAFT_IDS:
            return record_timing(folder, media, subtitles, draft)
        length, _, sentences = validate(media, subtitles, draft)
        return f'{article_id} {length:.2f}s | {len(sentences)} sentences | original pair verified'
    if media.exists() or subtitles.exists():
        raise ValueError('Found only one file in the output pair.')

    with TemporaryDirectory(prefix=f'.{article_id.lower()}-', dir=media.parent) as temp:
        temporary_media = Path(temp) / media.name
        temporary_srt = Path(temp) / subtitles.name
        result = subprocess.run(
            [
                sys.executable, '-m', 'edge_tts', '--voice', VOICE, f'--rate={RATE}',
                '--file', str(folder / 'en-narration.txt'), '--no-progress',
                '--write-media', str(temporary_media), '--write-subtitles', str(temporary_srt),
            ],
            capture_output=True, text=True, timeout=480,
        )
        if result.returncode:
            error = result.stderr.strip().splitlines()
            detail = re.sub(r'(?:https?|wss)://\S+', '[service URL]', error[-1]) if error else 'empty response'
            raise RuntimeError(f'{TOOL} exited {result.returncode}: {detail}')
        verified = validate(temporary_media, temporary_srt, draft)
        # Link complete files into place exclusively, then remove the temporary names.
        subtitles.hardlink_to(temporary_srt)
        try:
            media.hardlink_to(temporary_media)
        except OSError:
            subtitles.unlink()
            raise
    return record_timing(folder, media, subtitles, draft, verified) + ' | MP3 and SRT'


def record(folder):
    article_id = folder.name[:6]
    media = R / AUDIO / f'{article_id.lower()}.mp3'
    return record_timing(folder, media, media.with_suffix('.srt'), manuscript(folder))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ids', nargs='*', help='Article IDs. By default, produce existing drafts awaiting audio.')
    parser.add_argument('--workers', type=int, choices=(1, 2, 3), default=1)
    parser.add_argument('--timings', action='store_true', help='Record paragraph anchors from existing MP3 and SRT pairs.')
    args = parser.parse_args()
    if not args.timings:
        try:
            installed = f"edge-tts {version('edge-tts')}"
        except PackageNotFoundError:
            installed = None
        if installed != TOOL:
            parser.error(f'Install {TOOL} in the production Python environment.')
    folders = {p.parent.name[:6]: p.parent for p in sorted(DRAFTS.glob('C0[1-9]-*/C0[1-9]-*/en-narration.txt'))}
    requested = list(dict.fromkeys(value.upper() for value in args.ids))
    missing = set(requested) - folders.keys()
    if missing:
        parser.error(f'Missing manuscripts for {", ".join(sorted(missing))}.')
    if not requested:
        for article_id in folders:
            if article_id in PUBLISHED_DRAFT_IDS:
                continue
            has_pair = all(
                (R / AUDIO / f'{article_id.lower()}.{extension}').is_file()
                for extension in ('mp3', 'srt')
            )
            if has_pair == args.timings:
                requested.append(article_id)
    job = record if args.timings else render
    failed = False
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [(id, pool.submit(job, folders[id])) for id in requested]
        for id, future in futures:
            try:
                print(future.result(), flush=True)
            except (OSError, AssertionError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
                print(f'{id}: {error}', file=sys.stderr, flush=True)
                failed = True
    return int(failed)


if __name__ == '__main__':
    raise SystemExit(main())
