"""After editing data/content.json, sync it into the browser bundle without regenerating content."""
from pathlib import Path
import json,subprocess
ROOT=Path(__file__).resolve().parents[1]
data=json.loads((ROOT/'data/content.json').read_text())
subprocess.run(['node',str(ROOT/'tests/test_engine.cjs')],check=True)
(ROOT/'src/content.js').write_text('window.BETWEEN_CONTENT = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
print('Synced data/content.json -> src/content.js')
