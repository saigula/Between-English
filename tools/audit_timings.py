"""Audit all 270 chapters in data/timings.json for potential forced-alignment anomalies."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def audit_all() -> dict:
    chapters = {c["id"]: c for c in json.loads((ROOT / "data/chapters.json").read_text(encoding="utf-8"))}
    timings = json.loads((ROOT / "data/timings.json").read_text(encoding="utf-8"))

    flagged: list[dict] = []
    stats = {
        "totalChapters": len(timings),
        "humanReviewed": 0,
        "totalSentences": 0,
        "issueCounts": {
            "fast_sentence": 0,
            "slow_sentence": 0,
            "large_gap": 0,
            "late_start": 0,
            "tail_gap": 0,
        },
    }

    for cid, ts in sorted(timings.items()):
        ch = chapters[cid]
        dur = float(ch["duration"])
        if ts.get("humanReviewed"):
            stats["humanReviewed"] += 1
        sents = ts.get("sentences", [])
        stats["totalSentences"] += len(sents)

        issues: list[dict] = []
        if sents:
            if sents[0]["start"] > 12.0:
                issues.append({"type": "late_start", "detail": f"首句起点 {sents[0]['start']:.2f}s 偏晚（可能含较长标题停顿或偏移）"})
                stats["issueCounts"]["late_start"] += 1
            tail = dur - sents[-1]["end"]
            if tail > 4.0:
                issues.append({"type": "tail_gap", "detail": f"末句结束距音频结尾差 {tail:.2f}s（可能提前截断或尾部静音过长）"})
                stats["issueCounts"]["tail_gap"] += 1

        prev_end = None
        for idx, s in enumerate(sents):
            span = float(s["end"]) - float(s["start"])
            words = len(s["text"].split())
            wps = words / span if span > 0 else 999.0
            if (words >= 8 and (span < 0.8 or wps > 6.5)) or (
                5 <= words < 8 and (span < 0.55 or wps > 8.5)
            ):
                issues.append({"type": "fast_sentence", "sentence": idx, "detail": f"第 {idx+1} 句 {words} 词仅占 {span:.2f}s（{wps:.1f} 词/秒）"})
                stats["issueCounts"]["fast_sentence"] += 1
            elif words >= 3 and wps < 1.0 and span > 8.0:
                issues.append({"type": "slow_sentence", "sentence": idx, "detail": f"第 {idx+1} 句 {words} 词拉长至 {span:.2f}s（{wps:.2f} 词/秒）"})
                stats["issueCounts"]["slow_sentence"] += 1
            if prev_end is not None:
                gap = float(s["start"]) - prev_end
                if gap > 3.5:
                    issues.append({"type": "large_gap", "sentence": idx, "detail": f"第 {idx}→{idx+1} 句间空白 {gap:.2f}s"})
                    stats["issueCounts"]["large_gap"] += 1
            prev_end = float(s["end"])

        if issues:
            flagged.append({
                "id": cid,
                "titleZh": ch["titleZh"],
                "duration": dur,
                "issueCount": len(issues),
                "issues": issues[:8],
            })

    flagged.sort(key=lambda x: (-x["issueCount"], x["id"]))
    report = {
        "summary": {
            **stats,
            "flaggedChapters": len(flagged),
            "cleanChapters": len(timings) - len(flagged),
        },
        "priorityReviewQueue": flagged[:30],
        "allFlagged": flagged,
    }
    out = ROOT / "qa/reports/timing-audit.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


if __name__ == "__main__":
    rep = audit_all()
    s = rep["summary"]
    print(f"Timing audit complete: {s['totalChapters']} chapters ({s['totalSentences']} sentences), "
          f"{s['cleanChapters']} clean, {s['flaggedChapters']} flagged. Issues: {s['issueCounts']}")
    for item in rep["priorityReviewQueue"][:10]:
        print(f"  - {item['id']} ({item['titleZh']}): {item['issueCount']} issues — {item['issues'][0]['detail']}")
