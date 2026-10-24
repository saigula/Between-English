"""Add ECDICT entries for words in the bundled catalogue that the offline dictionary lacks.

Development-only: python3 tools/import_dictionary_words.py path/to/ecdict.csv
The CSV must match the upstream SHA-256 recorded in data/sources.json. Existing entries are
never changed. Words ECDICT does not contain (names, places, spoken sounds) use the project
glosses below and are marked as project editorial glosses, as earlier imports did.
"""
from pathlib import Path
import csv, hashlib, json, re, sys

R = Path(__file__).resolve().parents[1]
PROJECT = 'Project editorial gloss from bundled source text'
# Only for words absent from ECDICT; each gloss is written from the sentence it appears in.
GLOSSES = json.loads((R / 'pipeline/new-nine-glosses.json').read_text()) if (R / 'pipeline/new-nine-glosses.json').exists() else {}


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


def main(path):
    sources = json.loads((R / 'data/sources.json').read_text())
    digest = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    assert digest == sources['dictionary']['upstreamSha256'], 'ECDICT snapshot differs from the recorded upstream hash'
    dictionary = json.loads((R / 'data/dictionary.json').read_text())
    needed = set()
    for chapter in json.loads((R / 'data/chapters.json').read_text()):
        for paragraph in chapter['paragraphs']:
            for word in re.findall(r"[A-Za-z]+(?:[’'][A-Za-z]+)?", paragraph):
                key = word.lower().replace('’', "'")
                if key not in dictionary and not (key.endswith("'s") and key[:-2] in dictionary):
                    needed.add(key)
    rows, bases = {}, {}
    with open(path, newline='', encoding='utf-8') as handle:
        for row in csv.DictReader(handle):
            key = row['word'].lower()
            if key not in rows or row['word'] == key:
                rows[key] = row
            for part in row['exchange'].split('/'):
                if ':' in part and part[0] != '0' and part[0] != '1':
                    bases.setdefault(part.split(':', 1)[1].lower(), key)
    added, missing = {}, []
    # Possessives resolve to their base word in the build, so add the base first.
    for key in sorted(needed, key=lambda k: k.endswith("'s")):
        if key.endswith("'s"):
            base = key[:-2]
            if base not in added and base in rows:
                added[base] = entry_from(rows[base])
            if base in added:
                continue
        entry = entry_from(rows[key]) if key in rows else None
        if entry is None and key in bases and bases[key] in rows:
            entry = entry_from(rows[bases[key]], key)
        if entry is None and key in GLOSSES:
            short, sense = GLOSSES[key]
            entry = {'short': short, 'senses': [sense], 'definition': '', 'phonetic': '', 'source': PROJECT}
        if entry is None:
            missing.append(key)
        else:
            added[key] = entry
    if missing:
        print('No ECDICT entry or project gloss:', ' '.join(missing))
        sys.exit(1)
    dictionary.update(added)
    # Names and spoken sounds whose ECDICT entry means something unrelated get a leading project gloss.
    names = json.loads((R / 'pipeline/new-nine-name-glosses.json').read_text())
    for key, (short, sense) in ((k, v) for k, v in names.items() if not k.startswith('_')):
        entry = dictionary[key]
        if 'editorialNote' not in entry:
            entry.update(short=short, senses=[sense] + entry['senses'],
                         editorialNote='Project gloss supplies the meaning used in the bundled text before the complete imported entry.')
    (R / 'data/dictionary.json').write_text(json.dumps(dict(sorted(dictionary.items())), ensure_ascii=False, indent=2) + '\n')
    print('Added', len(added), 'entries;', sum('source' in e for e in added.values()), 'project glosses')


if __name__ == '__main__':
    main(sys.argv[1])
