"""Generate a local editorial worksheet from the authoritative content, with no fake approvals."""
from pathlib import Path
import json,html
R=Path(__file__).resolve().parents[1];c=json.loads((R/'data/content.json').read_text());esc=lambda x:html.escape(str(x))
parts=['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>句间内容审校工作表</title><style>body{font:16px/1.6 system-ui;max-width:1000px;margin:auto;padding:32px;color:#27202f;background:#fff8e9}article{padding:20px;border:1px solid;margin:20px 0;background:white;break-inside:avoid}pre{white-space:pre-wrap;overflow-wrap:anywhere}textarea{width:95%;height:80px}h2{margin-bottom:4px}audio{width:100%}@media print{details{display:block}textarea{border:1px solid}audio{display:none}}</style><h1>句间 · 内容与音频审校工作表</h1><p>待人类审校；没有预填通过结论。以对应内容版本与音频哈希为准。本页输入仅供当次填写，请打印为 PDF 留存，不会自动保存。</p><p>审校人：________ 日期：________ 教学背景：________</p>''']
for u in c['units']:
 parts.append(f'<article><h2>{esc(u["title"])}</h2><p>{esc(u["id"])} · L{u["level"]} · {esc(u["method"])} · 内容版本 {u["contentRevision"]}</p><p>{esc(u["objective"])}</p>')
 for st in u['steps']:
  parts.append(f'<details><summary>{esc(st["id"])} · {esc(st["title"])}</summary><pre>{esc(json.dumps(st,ensure_ascii=False,indent=2))}</pre>')
  if st.get('audio'):parts.append(f'<audio controls preload="none" src="../../assets/audio/{esc(st["audio"])}.mp3"></audio>')
  parts.append('</details>')
 parts.append('<p>自然度 □待审 □通过 □修改；答案／多解 □待审 □通过 □修改；难度 □待审 □通过 □修改；听审 □不适用 □待审 □通过 □修改</p><textarea aria-label="审校意见" placeholder="问题步骤、建议修订、听审时间点；不得以自动检查代替签核"></textarea></article>')
for f in c['forms']:
 parts.append(f'<h2>短测 {esc(f["id"])} 卷</h2>')
 for it in f['items']:
  parts.append(f'<article><h3>{esc(it["id"])}</h3><pre>{esc(json.dumps(it,ensure_ascii=False,indent=2))}</pre>')
  if it['dimension']=='listening':parts.append(f'<audio controls preload="none" src="../../assets/audio/{esc(it["id"])}.mp3"></audio>')
  parts.append('<p>结论 □待审 □通过 □修改</p><textarea aria-label="短测审校意见"></textarea></article>')
parts.append('</html>');(R/'qa/review/review-pack.html').write_text('\n'.join(parts))
coverage={'revision':c['revision'],'methods':{m['id']:{'units':sum(u['method']==m['id'] for u in c['units']),'levels':{str(l['id']):sum(u['method']==m['id'] and u['level']==l['id'] for u in c['units']) for l in c['levels']}} for m in c['methods']},'goals':{g['id']:sum(u['goal']==g['id'] for u in c['units']) for g in c['goals']},'humanApproved':False,'note':'Counts show coverage, not course adequacy or calibrated proficiency.'}
(R/'qa/reports/coverage-report.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2)+'\n');print('Generated review worksheet and coverage matrix')
