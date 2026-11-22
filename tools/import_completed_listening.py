"""Import local manuscripts with final MP3, SRT and paragraph clocks into the listening library."""

import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from align_content import REVIEW_VERSION, review_records
from import_dictionary_words import add_missing_words
from import_new_nine import AUDIO, CATEGORIES, DRAFTS, R, RATE, TOOL, VOICE, cues, manuscript, sentence_timings

DATA = R / 'data'
SECTION_LABEL = re.compile(r'^第\s*(\d+)(?:\s*[至–—-]\s*\d+)?\s*段(?:至末段|以后)?$')
EXPRESSION = re.compile(r'^\|\s*(.+?)\s*\|\s*第\s*(\d+)\s*段\s*\|\s*(.+?)\s*\|$', re.M)


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path, value):
    payload = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
    if path.is_file() and path.read_text(encoding='utf-8') == payload:
        return
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as temporary:
        temporary.write(payload)
        staged = Path(temporary.name)
    try:
        staged.chmod(path.stat().st_mode & 0o777 if path.exists() else 0o644)
        staged.replace(path)
    finally:
        staged.unlink(missing_ok=True)


def sections(card, count, override):
    starts = override
    if starts is None:
        starts = []
        for cell in re.findall(r'^\|\s*([^|]+?)\s*\|', card, re.M):
            label, sep, gist = cell.partition('｜')
            if not sep:
                continue
            match = SECTION_LABEL.fullmatch(label.strip())
            if match or label.strip() == '末段':
                starts.append((int(match[1]) if match else count, gist.strip()))
    if len(starts) < 2 or starts[0][0] != 1:
        raise ValueError('Missing opening or later section in production notes')
    ends = [number - 1 for number, _ in starts[1:]] + [count]
    groups = [
        {'from': number - 1, 'to': end, 'gist': gist}
        for (number, gist), end in zip(starts, ends, strict=True)
    ]
    if any(not (0 <= g['from'] < g['to'] <= count and 0 < len(g['gist']) <= 30) for g in groups):
        raise ValueError('Invalid companion section')
    return groups


def passage(card, chapter, source, timing, groups, extra):
    available = {}
    assignments = [(int(n), quote, meaning) for quote, n, meaning in EXPRESSION.findall(card)]
    for number, quote, meaning in assignments + extra:
        index = number - 1
        text = source['paragraphs'][index]
        found = re.search(re.escape(quote), text, re.I)
        if not found:
            raise ValueError(f'Unbound expression on paragraph {number}: {quote}')
        available.setdefault(index, []).append({'quote': found[0], 'meaning': meaning})

    recall = re.search(r'^\*\*复述选段\*\*\s*(.+)$', card, re.M)
    if not recall:
        raise ValueError('Missing recall instructions')
    recommended = set()
    for span in re.findall(r'第\s*([0-9、–—至 -]+)\s*段', recall[1]):
        for part in span.split('、'):
            numbers = re.findall(r'\d+', part)
            if numbers:
                recommended.update(range(int(numbers[0]) - 1, int(numbers[-1])))
    candidates = available.keys() & recommended
    if not candidates:
        raise ValueError('No annotated phrase in the recommended recall section')
    paragraph = min(candidates, key=lambda p: (-len(available[p]), p))
    phrases = available[paragraph]
    sentences = [s['text'] for s in timing['sentences'] if s['paragraph'] == paragraph]
    first, last = sentences[0], sentences[-1]
    highlights = [first] if first == last else [first, last]
    gist = next(group['gist'] for group in groups if group['from'] <= paragraph < group['to'])
    return {
        'id': f'{chapter}-p{paragraph + 1}',
        'paragraph': paragraph,
        'title': f'{gist} · 第 {paragraph + 1} 段',
        'objective': '按原文顺序复述这一段。',
        'rationale': recall[1],
        'structure': ' → '.join(highlights),
        'listening': f'回听「{phrases[0]["quote"]}」前后的语句。',
        'phrases': phrases,
        'question': {
            'prompt': '这段从什么细节讲起，结尾交代了什么？',
            'answer': source['meanings'][paragraph],
            'evidence': highlights,
        },
        'output': {
            'kind': 'memorize',
            'purpose': '用原文的句子顺序保留段落中的具体信息。',
            'prompt': '听过原音后，合上原文背出这一段。',
        },
    }


def verified_timing(folder, draft_id, draft):
    chapter_id = draft_id.lower()
    audio = R / AUDIO / f'{chapter_id}.mp3'
    srt = audio.with_suffix('.srt')
    clock = read_json(folder / '时间轴.json')
    paths = {'source': folder / 'en-narration.txt', 'audio': audio, 'subtitles': srt}
    if clock['id'] != chapter_id or any(not (R / clock[key]).samefile(path) for key, path in paths.items()):
        raise ValueError('Timeline paths do not match manuscript and audio')
    hashes = {
        'audioSha256': sha256(audio.read_bytes()).hexdigest(),
        'srtSha256': sha256(srt.read_bytes()).hexdigest(),
        'textSha256': sha256(json.dumps(draft['paragraphs'], ensure_ascii=False).encode()).hexdigest(),
    }
    if any(clock[key] != digest for key, digest in hashes.items()):
        raise ValueError('Timeline input hash mismatch')
    captions = cues(srt)
    sentences = sentence_timings(draft['title'], draft['paragraphs'], captions)
    duration = clock['duration']
    if (clock['title'] != captions[0] or clock['sentences'] != sentences or
            not isinstance(duration, (int, float)) or not math.isfinite(duration) or
            sentences[-1]['end'] > duration):
        raise ValueError('Caption lines or duration do not match archive')
    ranges = []
    for sentence in sentences:
        if sentence['paragraph'] == len(ranges):
            ranges.append({'start': sentence['start'], 'end': sentence['end']})
        else:
            ranges[-1]['end'] = sentence['end']
    if ranges != clock['paragraphs']:
        raise ValueError('Paragraph anchors do not match sentence captions')
    return clock, audio, srt


def records(folder, draft_id, layout):
    cid = draft_id.lower()
    category = draft_id[:3]
    _, _, _, tone, topic = CATEGORIES[category]
    notes = folder / '制作说明.md'
    bilingual = folder / '中英对照.md'
    card = notes.read_text(encoding='utf-8')
    draft = manuscript(folder)
    clock, audio, srt = verified_timing(folder, draft_id, draft)
    groups = sections(card, len(draft['paragraphs']), layout.get(draft_id))
    ranges = [
        {'from': g['from'], 'to': g['to'], 'start': clock['paragraphs'][g['from']]['start'],
         'end': clock['paragraphs'][g['to'] - 1]['end']}
        for g in groups
    ]
    reviews = review_records(ranges)
    paragraphs = clock['paragraphReviews']
    provenance = {key: clock[key] for key in ('audioSha256', 'textSha256')}
    original_paths = lambda path: f'project:{path.relative_to(R)}'
    level = int(draft['level'])
    difficulty = 'lighter' if level <= 4 else 'layered' if level <= 6 else 'challenging'
    chapter = {
        'id': cid, 'number': int(draft_id[4:]), 'title': draft['title'], 'titleZh': draft['titleZh'],
        'description': draft['hook'], 'paragraphs': draft['paragraphs'], 'collection': category.lower(),
        'duration': clock['duration'], 'audio': str(audio.relative_to(R)),
        'reader': f'AI 合成语音 · Microsoft {VOICE}', 'tone': tone, 'topic': topic,
        'difficulty': difficulty, 'difficultyNote': f'编辑目标难度 {level}（非 CEFR）· {draft["length"]} · {draft["status"]}',
    }
    lesson = passage(card, cid, draft, clock, groups, layout.get('_expressions', {}).get(draft_id, []))
    editorial = {
        'summary': draft['retell'], 'groups': groups, 'sourceVersion': REVIEW_VERSION, **provenance,
        'passages': [lesson], 'contexts': [],
    }
    timing = {
        'method': clock['method'], 'model': clock['model'],
        'humanReviewed': all(r['status'] == 'reviewed' for r in paragraphs + reviews),
        **provenance, 'srtSha256': clock['srtSha256'], 'title': clock['title'],
        'paragraphs': clock['paragraphs'], 'groups': ranges, 'sentences': clock['sentences'],
        'anchorReviews': [], 'paragraphReviews': paragraphs, 'groupReviews': reviews,
    }
    meanings = {
        'chapter': cid, 'kind': 'project-paragraph-meaning', 'textSha256': clock['textSha256'],
        'source': str(bilingual.relative_to(R)), 'paragraphs': draft['meanings'],
    }
    rights = re.search(r'^## 来源、署名与使用范围\s*\n(.+?)(?=^## |\Z)', card, re.M | re.S)
    if not rights or not rights[1].strip():
        raise ValueError('Missing text rights and attribution notes')
    source = {
        'id': cid, 'path': chapter['audio'], 'source': original_paths(folder / 'en-narration.txt'),
        'collection': original_paths(folder),
        'textAttribution': '句间 Between English',
        'textRights': rights[1].strip(),
        'productionNotes': original_paths(notes),
        'licenseStatement': f'Project-written text; narration synthesised with {TOOL} '
                            f'(Microsoft Edge online TTS, voice {VOICE}, rate {RATE}). '
                            'Microsoft service terms for redistribution and commercial use not yet verified.',
        'licenseSource': 'https://github.com/rany2/edge-tts',
        'reader': f'AI synthetic voice · Microsoft {VOICE}',
        'readerSource': 'https://github.com/rany2/edge-tts',
        'subtitles': str(srt.relative_to(R)),
        'regionCaveat': 'Rights to distribute synthetic speech differ by service terms and region; verify before release.',
        'sha256': clock['audioSha256'], 'edited': False,
    }
    return chapter, editorial, timing, meanings, source


def main(dictionary_path):
    layout = read_json(R / 'pipeline/listening-sections.json')
    chapters = {c['id']: c for c in read_json(DATA / 'chapters.json')}
    editorial = read_json(DATA / 'learning-editorial.json')
    timings = read_json(DATA / 'timings.json')
    sources = read_json(DATA / 'sources.json')
    recordings = {item['id']: item for item in sources['recordings']}
    meanings = {}
    imported = []
    for path in sorted(DRAFTS.glob('C0[1-9]-*/C0[1-9]-*/时间轴.json')):
        folder = path.parent
        draft_id = folder.name[:6]
        cid = draft_id.lower()
        # Preserve existing entries, including any editorial choices and individual review records.
        if (all(cid in data for data in (chapters, editorial, timings, recordings)) and
                (DATA / 'meanings' / f'{cid}.json').is_file()):
            continue
        try:
            chapters[cid], editorial[cid], timings[cid], meanings[cid], recordings[cid] = records(
                folder, draft_id, layout,
            )
        except (ValueError, OSError, AssertionError) as error:
            raise SystemExit(f'{draft_id}: {error}') from error
        imported.append(cid)
    # Group the browse order without changing existing entries' order within each collection.
    # The first entry also anchors the unkeyed v1 study record.
    catalog = sorted(chapters.values(), key=lambda chapter: chapter['collection'])
    if not set(chapters) == set(editorial) == set(timings) == set(recordings):
        raise SystemExit('Runtime content files do not describe the same library')
    dictionary = read_json(DATA / 'dictionary.json')
    dictionary = add_missing_words(catalog, dictionary, dictionary_path, sources['dictionary'])
    sources['recordings'] = [recordings[chapter['id']] for chapter in catalog]
    for cid, entry in meanings.items():
        write_json(DATA / 'meanings' / f'{cid}.json', entry)
    write_json(DATA / 'dictionary.json', dict(sorted(dictionary.items())))
    write_json(DATA / 'learning-editorial.json', dict(sorted(editorial.items())))
    write_json(DATA / 'timings.json', dict(sorted(timings.items())))
    write_json(DATA / 'sources.json', sources)
    write_json(DATA / 'chapters.json', catalog)
    print(f'Imported {len(imported)} chapters; {len(catalog)} in the listening library.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dictionary', type=Path, help='Path to the recorded ECDICT snapshot when new words need entries')
    main(parser.parse_args().dictionary)
