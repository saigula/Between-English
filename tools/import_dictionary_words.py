"""Add ECDICT entries for words in the bundled catalogue that the offline dictionary lacks.

Development-only: python3 tools/import_dictionary_words.py path/to/ecdict.csv
The CSV must match the upstream SHA-256 recorded in data/sources.json. Words that are
absent from ECDICT can have a project gloss anchored to the bundled source text.
"""
from pathlib import Path
import csv
import hashlib
import json
import re
import sys

R = Path(__file__).resolve().parents[1]
PROJECT = 'Project editorial gloss from bundled source text'
WORD = re.compile(r"[A-Za-z]+(?:[’'][A-Za-z]+)?")


def glosses():
    result = {}
    for filename in ('new-nine-glosses.json', 'listening-glosses.json'):
        path = R / 'pipeline' / filename
        if path.is_file():
            result.update(json.loads(path.read_text()))
    return result


def entry_from(row, word=None):
    senses = [s.strip() for s in row['translation'].split('\\n') if s.strip()]
    if not senses:
        return None
    first = re.sub(r'^(?:[a-z]+\.\s*)+', '', senses[0])
    short = re.split(r'[,，；;]', first)[0].strip() or senses[0]
    entry = {'short': short, 'senses': senses, 'definition': row['definition'].replace('\\n', '\n').strip(),
             'phonetic': row['phonetic']}
    if word:
        entry['senses'] = [f'词形说明：本文的 {word} 对应 {row["word"].lower()}。'] + senses
        entry['sourceWord'] = row['word'].lower()
    return entry


def missing_words(chapters, dictionary):
    words = {word.lower().replace('’', "'") for chapter in chapters
             for paragraph in chapter['paragraphs'] for word in WORD.findall(paragraph)}
    return {word for word in words if word not in dictionary
            and not (word.endswith("'s") and word[:-2] in dictionary)}


def add_missing_words(chapters, dictionary, path, source):
    needed = missing_words(chapters, dictionary)
    if not needed:
        return dictionary
    if path is None:
        raise SystemExit(f'{len(needed)} words need entries. Supply the recorded ECDICT CSV with --dictionary.')
    digest = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    if digest != source['upstreamSha256']:
        raise SystemExit('ECDICT snapshot differs from the recorded upstream hash')

    candidates = needed | {word[:-2] for word in needed if word.endswith("'s")}
    rows, inflections = {}, {}
    with open(path, newline='', encoding='utf-8') as handle:
        for row in csv.DictReader(handle):
            key = row['word'].lower()
            if not row['translation'].strip():
                continue
            if key in candidates and (key not in rows or row['word'] == key):
                rows[key] = row
            for part in row['exchange'].split('/'):
                tag, _, inflected = part.partition(':')
                if tag not in ('0', '1') and inflected.lower() in candidates:
                    inflections.setdefault(inflected.lower(), row)
    project = glosses()

    def lookup(key):
        if key in rows:
            return entry_from(rows[key])
        if key in inflections:
            return entry_from(inflections[key], key)
        if key in project:
            short, sense = project[key]
            return {'short': short, 'senses': [sense], 'definition': '', 'phonetic': '', 'source': PROJECT}
        return None

    added = {}
    unresolved = []
    for key in sorted(needed, key=lambda k: (k.endswith("'s"), k)):
        if key.endswith("'s"):
            base = key[:-2]
            if base not in dictionary and base not in added and (entry := lookup(base)) is not None:
                added[base] = entry
            if base in dictionary or base in added:
                continue
        entry = lookup(key)
        if entry is None:
            unresolved.append(key)
        else:
            added[key] = entry
    if unresolved:
        raise SystemExit('No ECDICT entry or project gloss: ' + ' '.join(unresolved))
    print('Added', len(added), 'entries;', sum('source' in e for e in added.values()), 'project glosses')
    return {**dictionary, **added}


def main(path):
    sources = json.loads((R / 'data/sources.json').read_text())['dictionary']
    dictionary = json.loads((R / 'data/dictionary.json').read_text())
    chapters = json.loads((R / 'data/chapters.json').read_text())
    dictionary = add_missing_words(chapters, dictionary, Path(path), sources)
    # Names and spoken sounds whose ECDICT entry means something unrelated keep the original glosses.
    names = json.loads((R / 'pipeline/new-nine-name-glosses.json').read_text())
    for key, (short, sense) in ((k, v) for k, v in names.items() if not k.startswith('_')):
        entry = dictionary[key]
        if 'editorialNote' not in entry:
            entry.update(short=short, senses=[sense] + entry['senses'],
                         editorialNote='Project gloss supplies the meaning used in the bundled text before the complete imported entry.')
    (R / 'data/dictionary.json').write_text(json.dumps(dict(sorted(dictionary.items())), ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main(sys.argv[1])
