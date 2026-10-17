"""Development-only word anchors matched to bundled source text, never estimated times.
ASR is automatic, not human-certified. Missing or conflicting anchors remain null.
Existing cached recognitions can be processed with stdlib Python; new audio needs
an isolated mlx-whisper + imageio-ffmpeg environment and a local model.
"""
from pathlib import Path
import difflib, hashlib, json, os, re, subprocess, sys

R = Path(__file__).resolve().parents[1]
CACHE = R / '.cache/alignment'
MODEL = 'mlx-community/whisper-base.en-mlx'
REVIEW_VERSION = 'review-2026-10-03-v1'


def range_hash(boundary):
    return hashlib.sha256(json.dumps(boundary, sort_keys=True, separators=(',', ':')).encode()).hexdigest() if boundary else None


def review_records(boundaries, previous=(), source_unchanged=False):
    records = []
    for i, boundary in enumerate(boundaries):
        digest = range_hash(boundary)
        old = previous[i] if source_unchanged and i < len(previous) else None
        if old and old.get('rangeSha256') == digest and old.get('version') == REVIEW_VERSION:
            records.append(old)
        else:
            records.append({'status': 'pending' if boundary else 'unavailable',
                            'reviewer': None, 'reviewedAt': None, 'version': REVIEW_VERSION,
                            'boundaryToleranceSeconds': .25, 'rangeSha256': digest,
                            'firstWordComplete': None, 'lastWordComplete': None})
    return records


def retain_reviewed_ranges(boundaries, previous, reviews):
    # Human calibration remains authoritative for the same audio/text/version.
    for i, old in enumerate(previous):
        review = reviews[i] if i < len(reviews) else {}
        if i < len(boundaries) and old and review.get('status') == 'reviewed' and review.get('version') == REVIEW_VERSION and review.get('rangeSha256') == range_hash(old) and review.get('firstWordComplete') is True and review.get('lastWordComplete') is True and review.get('reviewer') and review.get('reviewedAt'):
            boundaries[i] = old


def tokens(text):
    # These source spellings elongate the sung words, rather than add speech.
    text = re.sub(r'Soo[—-]oop', 'Soup', text, flags=re.I)
    text = re.sub(r'e[—-]e[—-]evening', 'evening', text, flags=re.I)
    text = re.sub(r'Beau[—-]ootiful', 'Beautiful', text, flags=re.I)
    # The Gutenberg edition explicitly identifies these as later-edition notes.
    if text.startswith('[later editions'):
        return []
    return re.findall('[a-z]+', text.lower().replace('’', "'"))


def align(chapter, result, groups, reviews=()):
    heard, clocks = [], []
    for seg in result['segments']:
        for word in seg.get('words', []):
            for token in tokens(word['word']):
                heard.append(token)
                clocks.append((word['start'], word['end']))
    source, spans = [], []
    for paragraph in chapter['paragraphs']:
        words = tokens(paragraph)
        spans.append((len(source), len(source) + len(words)))
        source.extend(words)
    mapping, exact = {}, set()
    ops = difflib.SequenceMatcher(None, source, heard, autojunk=False).get_opcodes()
    for i, (tag, a, b, x, y) in enumerate(ops):
        if tag == 'equal':
            for k in range(b - a):
                mapping[a + k] = clocks[x + k]
                exact.add(a + k)
        elif tag == 'replace':
            left = i > 0 and ops[i - 1][0] == 'equal' and ops[i - 1][2] - ops[i - 1][1] >= 2
            right = i + 1 < len(ops) and ops[i + 1][0] == 'equal' and ops[i + 1][2] - ops[i + 1][1] >= 2
            # Bounded spelling substitutions need exact neighboring speech;
            # terminal words can use the one available side with stricter context.
            terminal = (a == 0 or b == len(source)) and (left or right)
            if not ((left and right) or terminal):
                continue
            if b - a == 1 and 1 < y - x <= 3 and difflib.SequenceMatcher(None, source[a], ''.join(heard[x:y])).ratio() >= .9:
                mapping[a] = (clocks[x][0], clocks[y - 1][1])
            elif b == len(source) and b - a == 1 and left and difflib.SequenceMatcher(None, source[a], heard[x]).ratio() >= .5:
                # Recording credits after the final source word are not part of it.
                mapping[a] = clocks[x]
            elif b - a == y - x and b - a <= 3:
                for k in range(b - a):
                    threshold = .4 if len(source[a + k]) <= 3 and left and right else .6
                    if difflib.SequenceMatcher(None, source[a + k], heard[x + k]).ratio() >= threshold:
                        mapping[a + k] = clocks[x + k]
    for review in reviews:
        a, b = spans[review['paragraph']]
        token = a if review['side'] == 'start' else b - 1
        assert source[token] == review['word'], 'Reviewed source boundary changed'
        assert review['clip']['start'] <= review['start'] < review['end'] <= review['clip']['end']
        mapping[token] = (review['start'], review['end'])

    def span_range(a, b):
        if b <= a or a not in mapping or b - 1 not in mapping:
            return None
        if sum(k in exact for k in range(a, b)) / (b - a) < .65:
            return None
        start, end = mapping[a][0], mapping[b - 1][1]
        if not 0 <= start < end <= chapter['duration']:
            return None
        return {'start': round(start, 2), 'end': round(end, 2)}

    paragraphs = [span_range(a, b) for a, b in spans]
    previous = None
    for i, paragraph in enumerate(paragraphs):
        if paragraph:
            if previous is not None and paragraph['start'] < paragraphs[previous]['end']:
                # Neither side of overlapping ASR word clocks is a certified boundary.
                paragraphs[previous] = paragraphs[i] = None
                previous = None
            else:
                previous = i
    sections = []
    for group in groups:
        spoken = [i for i in range(group['from'], group['to']) if spans[i][1] > spans[i][0]]
        boundary = span_range(spans[spoken[0]][0], spans[spoken[-1]][1]) if spoken else None
        sections.append({'from': group['from'], 'to': group['to'], **boundary} if boundary else None)
    return paragraphs, sections


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    chapters = json.loads((R / 'data/chapters.json').read_text())
    editorial = json.loads((R / 'data/learning-editorial.json').read_text())
    output = json.loads((R / 'data/timings.json').read_text())
    for chapter in chapters:
        if len(sys.argv) > 1 and chapter['id'] not in sys.argv[1:]:
            continue
        raw = CACHE / (chapter['id'] + '.json')
        audio_hash = hashlib.sha256((R / chapter['audio']).read_bytes()).hexdigest()
        if raw.exists():
            assert output.get(chapter['id'], {}).get('audioSha256') == audio_hash, 'Cached recording changed; regenerate recognition'
        else:
            os.environ['HF_HOME'] = str(R / '.cache/huggingface')
            os.environ['HF_HUB_OFFLINE'] = '1'
            import imageio_ffmpeg, numpy as np, mlx_whisper
            print('Recognizing', chapter['id'], flush=True)
            pcm = subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-i', str(R / chapter['audio']), '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'])
            result = mlx_whisper.transcribe(np.frombuffer(pcm, dtype=np.float32), path_or_hf_repo=MODEL, word_timestamps=True, language='en', verbose=None, condition_on_previous_text=False)
            raw.write_text(json.dumps(result, ensure_ascii=False))
        old = output.get(chapter['id'], {})
        reviews = old.get('anchorReviews', [])
        paragraphs, sections = align(chapter, json.loads(raw.read_text()), editorial[chapter['id']]['groups'], reviews)
        text_hash = hashlib.sha256(json.dumps(chapter['paragraphs'], ensure_ascii=False).encode()).hexdigest()
        unchanged = old.get('audioSha256') == audio_hash and old.get('textSha256') == text_hash
        if unchanged:
            retain_reviewed_ranges(paragraphs, old.get('paragraphs', []), old.get('paragraphReviews', []))
            retain_reviewed_ranges(sections, old.get('groups', []), old.get('groupReviews', []))
        paragraph_reviews = review_records(paragraphs, old.get('paragraphReviews', []), unchanged)
        group_reviews = review_records(sections, old.get('groupReviews', []), unchanged)
        human_reviewed = all(r['status'] in ('reviewed', 'unavailable') for r in paragraph_reviews + group_reviews)
        output[chapter['id']] = {'method': 'ASR word anchors + source text and neighboring-word match', 'model': MODEL, 'humanReviewed': human_reviewed, 'audioSha256': audio_hash, 'textSha256': text_hash, 'paragraphs': paragraphs, 'groups': sections, 'anchorReviews': reviews, 'paragraphReviews': paragraph_reviews, 'groupReviews': group_reviews}
        print(chapter['id'], 'paragraphs', sum(p is not None for p in paragraphs), '/', len(paragraphs), 'sections', sum(g is not None for g in sections), '/', len(sections), flush=True)
    (R / 'data/timings.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n')


def self_check():
    chapter = {'paragraphs': ['Alpha beta gamma', 'delta epsilon zeta'], 'duration': 8}
    result = {'segments': [{'words': [{'word': word, 'start': i, 'end': i + 1} for i, word in enumerate('Alpha beta gamma delta epsilon zeta'.split())]}]}
    groups = [{'from': 0, 'to': 2}]
    paragraphs, sections = align(chapter, result, groups)
    assert paragraphs == [{'start': 0, 'end': 3}, {'start': 3, 'end': 6}]
    result['segments'][0]['words'][3]['start'] = 2.5
    assert align(chapter, result, groups)[0] == [None, None]
    assert align(chapter, result, groups)[1] == sections
    chapter['paragraphs'] = ['Shrink away altogether']
    result['segments'][0]['words'] = [{'word': word, 'start': i, 'end': i + 1} for i, word in enumerate('Shrink away all together'.split())]
    assert align(chapter, result, [{'from': 0, 'to': 1}])[0] == [{'start': 0, 'end': 4}]
    assert tokens('Soo—oop of the e—e—evening') == ['soup', 'of', 'the', 'evening']
    assert tokens('[later editions continued as follows More text]') == []
    boundary = {'start': 0, 'end': 3}
    pending = review_records([boundary, None])
    assert [r['status'] for r in pending] == ['pending', 'unavailable']
    reviewed = {**pending[0], 'status': 'reviewed', 'reviewer': 'test fixture'}
    assert review_records([boundary], [reviewed], True)[0] == reviewed
    assert review_records([{'start': .1, 'end': 3}], [reviewed], True)[0]['status'] == 'pending'
    assert review_records([boundary], [reviewed], False)[0]['status'] == 'pending'
    signed = {**reviewed, 'reviewedAt': '2026-10-03T00:00:00Z', 'firstWordComplete': True, 'lastWordComplete': True}
    generated = [{'start': .1, 'end': 3}]
    retain_reviewed_ranges(generated, [boundary], [signed])
    assert generated == [boundary]
    generated = [{'start': .1, 'end': 3}]
    retain_reviewed_ranges(generated, [boundary], [pending[0]])
    assert generated[0]['start'] == .1


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        self_check()
        print('Alignment checks passed')
    else:
        main()
