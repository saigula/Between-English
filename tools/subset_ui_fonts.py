"""Subset the redistributable Noto Serif CJK SC already used by the UI."""

from argparse import ArgumentParser
from hashlib import file_digest
from pathlib import Path
from unicodedata import category, name
import json
import re

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM_SHA256 = "2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca"


def json_file(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def subset_font(source, output, points):
    with TTFont(source, recalcTimestamp=False) as font:
        options = subset.Options()
        options.hinting = False
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        job = subset.Subsetter(options=options)
        job.populate(unicodes=points)
        job.subset(font)
        font.flavor = "woff2"
        font.save(output)
    print(f"{output.name}: {output.stat().st_size:,} bytes")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="NotoSerifCJKsc-Regular.otf from upstream Serif2.003")
    parser.add_argument("--output", type=Path, default=ROOT / "assets/fonts")
    args = parser.parse_args()
    with args.source.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != UPSTREAM_SHA256:
            parser.error("Use the Noto Serif CJK SC Regular source from Serif2.003")
    args.output.mkdir(parents=True, exist_ok=True)

    chapters = json_file("chapters.json")
    collections = json_file("collections.json")
    editorial = json_file("learning-editorial.json")
    ui = [file.read_text(encoding="utf-8") for file in (ROOT / "src").rglob("*.js")]
    english = [chapter["title"] + " ".join(chapter["paragraphs"]) for chapter in chapters]
    chinese_titles = [chapter["titleZh"] for chapter in chapters]
    chinese_titles.extend(item["title"] for item in collections)
    for item in editorial.values():
        for passage in item["passages"]:
            chinese_titles.extend([passage["title"], passage["question"]["prompt"]])
            english.append(passage["structure"])
            english.extend(passage["question"]["evidence"])
            english.extend(phrase["quote"] for phrase in passage["phrases"])

    basic = set(range(0x20, 0x7F))
    latin = basic | {
        ord(char) for char in "".join(english + ui)
        if name(char, "").startswith("LATIN") or (
            ord(char) < 0x3000 and category(char)[0] in "MNPZ"
        )
    }
    markup_titles = [match for source in ui for match in re.findall(r"<h[1-3]\b[^>]*>(.*?)</h[1-3]>", source, re.S)]
    headings = latin | {
        ord(char) for char in "".join(chinese_titles + markup_titles + ["句间"])
        if name(char, "").startswith(("CJK", "IDEOGRAPHIC")) or 0x3000 <= ord(char) <= 0x303F
    }
    subset_font(args.source, args.output / "between-serif-latin.woff2", latin)
    subset_font(args.source, args.output / "between-serif-headings.woff2", headings)


if __name__ == "__main__":
    main()
