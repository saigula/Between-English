"""Import the nine 2026-10-19 manuscripts with their bundled Edge TTS narration.

Development-only. Reads each manuscript folder (en-narration.txt, 中英对照.md, 制作说明.md),
the generated MP3 and its edge-tts sentence SRT, and pipeline/new-nine-editorial.json.
English text is used exactly as written; timings come from the SRT cues, never estimated.
The previous LibriVox entries are moved, unchanged, into data/archive/ so no text is lost.
"""
from pathlib import Path
import hashlib, json, re, subprocess, sys
from align_content import review_records, REVIEW_VERSION

R = Path(__file__).resolve().parents[1]
DRAFTS = R / 'assets/八大分类内容创作规范/新稿八篇'
AUDIO = 'assets/audio/listening'
ARCHIVE = R / 'data/archive/librivox-2026-10.json'
VOICE = 'en-GB-SoniaNeural'
RATE = '-5%'
TOOL = 'edge-tts 7.3.1'

CATEGORIES = {
    'C01': ('人物与真实故事', 'Real People & True Stories', '事实可核查的真实人物或真实事件', 'dianlan', 'true'),
    'C02': ('创意故事', 'Creative Stories', '精心创作的虚构情节、幽默、悬疑与反转', 'dianlan', 'fiction'),
    'C03': ('知识科普', 'Knowledge & Explainers', '解释清楚一个可验证的知识问题', 'yanzhi', 'explainer'),
    'C04': ('地理与旅行', 'Geography & Travel', '真实世界的地点、地貌、文化和旅行经验', 'yanzhi', 'explainer'),
    'C05': ('心理与成长', 'Mind & Personal Growth', '理解心理机制，训练可行的习惯', 'yanzhi', 'explainer'),
    'C06': ('大自然', 'Nature & Living World', '认识自然生命、环境与生态过程', 'yanzhi', 'explainer'),
    'C07': ('科技与未来', 'Technology & the Future', '理解真实技术及其发展、挑战和未来可能', 'yanzhi', 'explainer'),
    'C08': ('艺术与创意', 'Arts & Creativity', '认识创造方法、美学思路和设计实践', 'yanzhi', 'explainer'),
    'C09': ('神话、寓言与经典', 'Myths, Fables & Classics', '有明确出处、流传已久的故事的重述与解读', 'dianlan', 'myth'),
}
# Editorial target 4/5 from each 制作说明 (not CEFR) mapped onto the app's three reading-load labels.
DIFFICULTY = {'4': 'lighter', '5': 'layered'}


def blocks(text):
    return [b.strip() for b in re.split(r'\n\s*\n', text.strip()) if b.strip()]


def field(card, name):
    match = re.search(r'^\| ' + re.escape(name) + r' \| (.+?) \|$', card, re.M)
    assert match, f'Missing {name}'
    return match.group(1).strip()


def manuscript(folder):
    title, *paragraphs = blocks((folder / 'en-narration.txt').read_text())
    bilingual = (folder / '中英对照.md').read_text()
    pairs = re.split(r'\n\*\*(\d+)\.\*\*\s*', bilingual)
    english, chinese = [], []
    for i in range(1, len(pairs), 2):
        assert int(pairs[i]) == len(english) + 1, 'Bilingual numbering gap'
        en, zh = blocks(pairs[i + 1])
        english.append(en)
        chinese.append(zh)
    assert english == paragraphs, f'{folder.name}: 中英对照 English differs from en-narration.txt'
    heading = bilingual.splitlines()[0].removeprefix('# ')
    title_zh, title_en = heading.split('｜')
    assert title_en == title, 'Title mismatch'
    card = (folder / '制作说明.md').read_text()
    return {'title': title, 'titleZh': title_zh, 'paragraphs': paragraphs, 'meanings': chinese,
            'hook': field(card, '独特钩子'), 'retell': field(card, '听完能复述的一句话'),
            'level': re.search(r'难度 (\d)', field(card, '篇幅 / 难度')).group(1),
            'length': field(card, '篇幅 / 难度').split(' ')[0], 'status': field(card, '虚构状态')}


def cues(path):
    out = []
    for block in blocks(path.read_text()):
        lines = block.splitlines()
        a, b = [sum(float(x) * m for x, m in zip(t.replace(',', '.').split(':'), (3600, 60, 1)))
                for t in lines[1].split(' --> ')]
        out.append({'start': round(a, 3), 'end': round(b, 3), 'text': ' '.join(lines[2:])})
    return out


def words(text):
    return re.findall(r'[a-z0-9]+', text.lower().replace('’', "'"))


def sentence_timings(title, paragraphs, srt):
    """Assign each SRT cue to the paragraph whose words it reads; cues never span paragraphs."""
    assert words(srt[0]['text']) == words(title), 'First cue must be the spoken title'
    out, cue = [], 1
    for p, paragraph in enumerate(paragraphs):
        # Character spans of each source word, so a cue maps to the manuscript's exact substring.
        spans = list(re.finditer(r'[a-z0-9]+', paragraph.lower().replace('’', "'")))
        target, cursor = [m.group() for m in spans], 0
        while cursor < len(target):
            heard = words(srt[cue]['text'])
            assert heard and target[cursor:cursor + len(heard)] == heard, f'Cue {cue + 1} does not match paragraph {p + 1}'
            begin, end = spans[cursor].start(), spans[cursor + len(heard) - 1].end()
            # Include opening quotes before the first word and punctuation after the last.
            while begin > 0 and not paragraph[begin - 1].isspace():
                begin -= 1
            while end < len(paragraph) and not paragraph[end].isspace():
                end += 1
            out.append({'paragraph': p, 'start': srt[cue]['start'], 'end': srt[cue]['end'],
                        'text': paragraph[begin:end]})
            cursor += len(heard)
            cue += 1
    assert cue == len(srt), 'Unused SRT cues'
    previous = 0
    for s in out:
        # edge-tts cue edges can overlap by tens of milliseconds; never let a range start before the last.
        s['start'] = round(max(s['start'], previous), 3)
        assert s['end'] > s['start'], 'Empty sentence range'
        previous = s['end']
    return out


def duration(path):
    import imageio_ffmpeg
    probe = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-i', str(path), '-f', 'null', '-'],
                           capture_output=True, text=True)
    stamps = re.findall(r'time=(\d+):(\d+):([\d.]+)', probe.stderr)
    h, m, s = stamps[-1]
    return round(int(h) * 3600 + int(m) * 60 + float(s), 2)


def main():
    load = lambda name: json.loads((R / 'data' / name).read_text())
    chapters, collections = load('chapters.json'), load('collections.json')
    editorial, timings, sources = load('learning-editorial.json'), load('timings.json'), load('sources.json')
    legacy = [c for c in chapters if c['collection'] in ('alice', 'wilde')]
    if legacy:
        ids = {c['id'] for c in legacy}
        assert not ARCHIVE.exists(), 'Archive already exists; refusing to overwrite'
        ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
        ARCHIVE.write_text(json.dumps({
            'note': '2026-10-23 从应用目录移出的 LibriVox 篇目。英文正文、编辑注释、时间轴与来源记录原样保留；'
                    '对应录音已按用户要求从应用中移除。逐段中文释义仍在 data/meanings/<id>.json。',
            'collections': [b for b in collections if b['id'] in ('alice', 'wilde')],
            'chapters': legacy,
            'editorial': {k: v for k, v in editorial.items() if k in ids},
            'timings': {k: v for k, v in timings.items() if k in ids},
            'recordings': [s for s in sources['recordings'] if s['id'] in ids],
        }, ensure_ascii=False, indent=2) + '\n')
        chapters = [c for c in chapters if c['id'] not in ids]
        collections = [b for b in collections if b['id'] not in ('alice', 'wilde')]
        editorial = {k: v for k, v in editorial.items() if k not in ids}
        timings = {k: v for k, v in timings.items() if k not in ids}
        sources['recordings'] = [s for s in sources['recordings'] if s['id'] not in ids]

    seed = json.loads((R / 'pipeline/new-nine-editorial.json').read_text())
    for folder in sorted(DRAFTS.glob('C0[1-9]-*')):
        if not folder.is_dir():
            continue
        code, number = folder.name[:3], int(folder.name[4:6])
        cid = folder.name[:6].lower()
        name, name_en, scope, colour, topic = CATEGORIES[code]
        draft, notes = manuscript(folder), seed[code]
        audio = f'{AUDIO}/{cid}.mp3'
        mp3, srt = R / audio, R / f'{AUDIO}/{cid}.srt'
        assert mp3.is_file() and srt.is_file(), f'Missing narration for {cid}'
        length = duration(mp3)
        audio_hash = hashlib.sha256(mp3.read_bytes()).hexdigest()
        text_hash = hashlib.sha256(json.dumps(draft['paragraphs'], ensure_ascii=False).encode()).hexdigest()
        sentences = sentence_timings(draft['title'], draft['paragraphs'], cues(srt))
        assert sentences[-1]['end'] <= length, 'Subtitle runs past the audio'
        paragraphs = []
        for p in range(len(draft['paragraphs'])):
            own = [s for s in sentences if s['paragraph'] == p]
            paragraphs.append({'start': own[0]['start'], 'end': own[-1]['end']})
        groups = [{'from': a, 'to': b, 'gist': gist} for a, b, gist in notes['groups']]
        sections = [{'from': g['from'], 'to': g['to'], 'start': paragraphs[g['from']]['start'],
                     'end': paragraphs[g['to'] - 1]['end']} for g in groups]
        if not any(b['id'] == cid[:3] for b in collections):
            collections.append({'id': cid[:3], 'title': name, 'titleEn': name_en, 'author': '句间原创',
                                'label': code, 'description': scope, 'tone': colour,
                                'edition': code[1:], 'textSource': f'project:{folder.relative_to(R)}',
                                'audioSource': f'project:{AUDIO}'})
        entry = {'id': cid, 'number': number, 'title': draft['title'], 'titleZh': draft['titleZh'],
                 'description': draft['hook'], 'paragraphs': draft['paragraphs'], 'collection': cid[:3],
                 'duration': length, 'audio': audio, 'reader': f'AI 合成语音 · Microsoft {VOICE}',
                 'tone': colour, 'topic': topic, 'difficulty': DIFFICULTY[draft['level']],
                 'difficultyNote': f'编辑目标难度 {draft["level"]}（非 CEFR）· {draft["length"]} · {draft["status"]}'}
        chapters = [c for c in chapters if c['id'] != cid] + [entry]
        passage = {'id': f'{cid}-p{notes["passage"]["paragraph"] + 1}', **notes['passage']}
        editorial[cid] = {'summary': draft['retell'], 'groups': groups, 'sourceVersion': REVIEW_VERSION,
                          'audioSha256': audio_hash, 'textSha256': text_hash, 'passages': [passage],
                          'contexts': [{'id': f'{cid}-p{x["paragraph"]}-{x["word"]}-{i}', **x}
                                       for i, x in enumerate(notes.get('contexts', []))]}
        timings[cid] = {'method': 'edge-tts sentence subtitles (SRT) matched to source words', 'model': f'{TOOL} {VOICE} {RATE}',
                        'humanReviewed': False, 'audioSha256': audio_hash, 'textSha256': text_hash,
                        'paragraphs': paragraphs, 'groups': sections, 'sentences': sentences, 'anchorReviews': [],
                        'paragraphReviews': review_records(paragraphs), 'groupReviews': review_records(sections)}
        (R / 'data/meanings' / f'{cid}.json').write_text(json.dumps(
            {'chapter': cid, 'kind': 'project-paragraph-meaning', 'textSha256': text_hash,
             'source': str((folder / '中英对照.md').relative_to(R)), 'paragraphs': draft['meanings']},
            ensure_ascii=False, indent=2) + '\n')
        sources['recordings'] = [s for s in sources['recordings'] if s['id'] != cid] + [{
            'id': cid, 'path': audio, 'source': f'project:{(folder / "en-narration.txt").relative_to(R)}',
            'collection': f'project:{folder.relative_to(R)}',
            'licenseStatement': f'Project-written text; narration synthesised with {TOOL} (Microsoft Edge online TTS, voice {VOICE}, rate {RATE}). '
                                'Microsoft service terms for redistribution and commercial use not yet verified.',
            'licenseSource': 'https://github.com/rany2/edge-tts',
            'reader': f'AI synthetic voice · Microsoft {VOICE}', 'readerSource': 'https://github.com/rany2/edge-tts',
            'subtitles': f'{AUDIO}/{cid}.srt', 'regionCaveat': 'Rights to distribute synthetic speech differ by service terms and region; verify before release.',
            'sha256': audio_hash, 'edited': False}]
        print(cid, length, 's', len(paragraphs), 'paragraphs', len(sentences), 'sentences')
    order = lambda c: c['id']
    chapters.sort(key=order)
    collections.sort(key=order)
    dump = lambda name, value: (R / 'data' / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    dump('chapters.json', chapters)
    dump('collections.json', collections)
    dump('learning-editorial.json', dict(sorted(editorial.items())))
    dump('timings.json', dict(sorted(timings.items())))
    dump('sources.json', sources)


if __name__ == '__main__':
    main()
