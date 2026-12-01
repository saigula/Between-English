#!/usr/bin/env python3
"""
Between English v2 文本盲审自动化质检脚本
用法：
  python3 verify_v2_quality.py                  # 检查全库 126 篇
  python3 verify_v2_quality.py C01              # 仅检查 C01 分类
  python3 verify_v2_quality.py C01-02 C01-03    # 仅检查指定编号
"""
import os, sys, json, re

from pathlib import Path
BASE = str(Path(__file__).resolve().parent)
SRC_DIR = os.path.join(BASE, "第一版270篇文章源文件")
CAT_JSON = os.path.join(BASE, "选题目录270篇/全部270篇目录.json")

# 9 篇原版 S 档标杆（按 v2 规范直接保留，豁免 v2 词数上限，仅校验句长 σ、综合分与结尾）
S_BENCHMARKS = {
    "C01-23", "C02-19", "C03-23", "C04-19", "C05-18",
    "C06-24", "C07-24", "C08-18", "C09-01",
}

FILLER_RX = re.compile(
    r"\b(part of the|there is a|there was a|side of the|end of the|edge of the|"
    r"you can see|close to the|in front of the|on the other side)\b",
    re.I,
)
CLOSING_RX = re.compile(
    r"^(Go back to|Back at|Back in|Back on|Look again|Return to|Now go back|Come back to)",
    re.I,
)

def target_wc_range(diff, len_type):
    if diff <= 3:
        return (280, 460) if len_type == "短篇" else (680, 1050)
    elif diff <= 6:
        return (340, 580) if len_type == "短篇" else (780, 1250)
    return (300, 3000)

def audit_article(en_path, diff, len_type, is_benchmark=False):
    text = open(en_path, encoding="utf-8").read().strip()
    lines = text.splitlines()
    body = "\n".join(lines[1:]).strip() if len(lines) > 1 else text
    words = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", body)
    w_lower = [w.lower() for w in words]
    wc = len(words)
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", body) if s.strip()]
    paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
    slens = [len(re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", s)) for s in sents]
    mean_sl = sum(slens) / len(slens) if slens else 0.0
    std_sl = (sum((x - mean_sl) ** 2 for x in slens) / len(slens)) ** 0.5 if slens else 0.0
    win = 50
    mattr = (
        sum(len(set(w_lower[i : i + win])) / win for i in range(len(w_lower) - win + 1))
        / (len(w_lower) - win + 1)
        if len(w_lower) >= win
        else 0.0
    )
    max_flat, cur = 0, 0
    for l in slens:
        if 7 <= l <= 16:
            cur += 1
            max_flat = max(max_flat, cur)
        else:
            cur = 0
    filler_500 = len(FILLER_RX.findall(body)) * 500.0 / wc if wc else 0.0
    f_end = 1 if (paras and CLOSING_RX.match(paras[-1])) else 0

    score_rhythm = min(35.0, max(0.0, (std_sl - 3.0) / 4.5 * 35.0))
    score_lex = min(25.0, max(0.0, (mattr - 0.72) / 0.08 * 25.0))
    score_filler = max(0.0, 20.0 - filler_500 * 3.5)
    score_flat = max(0.0, 10.0 - max(0, max_flat - 4) * 1.5)
    score_end = 0.0 if f_end else 10.0
    score = round(score_rhythm + score_lex + score_filler + score_flat + score_end, 1)

    lo, hi = target_wc_range(diff, len_type)
    wc_ok = True if is_benchmark else (lo <= wc <= hi)
    std_ok = std_sl >= 6.0
    score_ok = score >= 82.0
    passed = wc_ok and std_ok and score_ok and (f_end == 0)
    return {
        "wc": wc, "lo": lo, "hi": hi, "wc_ok": wc_ok,
        "mean_sl": round(mean_sl, 1), "std_sl": round(std_sl, 1),
        "mattr": round(mattr, 3), "filler_500": round(filler_500, 1),
        "max_flat": max_flat, "f_end": f_end, "score": score,
        "passed": passed, "is_benchmark": is_benchmark,
    }

def main():
    filters = sys.argv[1:]
    catalog = {c["编号"]: c for c in json.load(open(CAT_JSON, encoding="utf-8"))}
    total, passed_cnt = 0, 0
    failed_list = []

    for cat in sorted(os.listdir(SRC_DIR)):
        cpath = os.path.join(SRC_DIR, cat)
        if not os.path.isdir(cpath) or cat.startswith("."):
            continue
        for art in sorted(os.listdir(cpath)):
            apath = os.path.join(cpath, art)
            if not os.path.isdir(apath) or art.startswith("."):
                continue
            m = re.match(r"(C\d+-\d+)", art)
            if not m:
                continue
            aid = m.group(1)
            if filters and not any(aid == f or aid.startswith(f + "-") or cat.startswith(f) for f in filters):
                continue
            en_path = os.path.join(apath, "en-narration.txt")
            if not os.path.exists(en_path):
                continue
            meta = catalog.get(aid, {})
            diff = meta.get("难度系数", 1)
            ltype = meta.get("篇幅", "短篇")
            is_bm = aid in S_BENCHMARKS
            r = audit_article(en_path, diff, ltype, is_benchmark=is_bm)
            total += 1
            if r["passed"]:
                passed_cnt += 1
            else:
                failed_list.append((aid, art, diff, ltype, r))
            flag = "PASS (S-Benchmark)" if (r["passed"] and is_bm) else ("PASS" if r["passed"] else "FAIL")
            print(f"{aid:<7} | D{diff} {ltype} | wc={r['wc']:>4} ({r['lo']}-{r['hi']}) | σ={r['std_sl']:>4.1f} | MATTR={r['mattr']:.3f} | fill={r['filler_500']:>3.1f} | flat={r['max_flat']:>2} | score={r['score']:>5.1f} | {flag}")

    print(f"\nSummary: {passed_cnt}/{total} PASSED")
    if failed_list:
        print("Failed items:")
        for aid, art, diff, ltype, r in failed_list:
            reasons = []
            if not r["wc_ok"]: reasons.append(f"wc={r['wc']} not in [{r['lo']},{r['hi']}]")
            if r["std_sl"] < 6.0: reasons.append(f"σ={r['std_sl']}<6.0")
            if r["score"] < 82.0: reasons.append(f"score={r['score']}<82")
            if r["f_end"]: reasons.append("formulaic_end")
            print(f"  - {aid} ({art}): {', '.join(reasons)}")

if __name__ == "__main__":
    main()
