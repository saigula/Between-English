"""Verify the active long-audio application, never historical curriculum paths."""
from pathlib import Path
import subprocess,sys
R=Path(__file__).resolve().parents[1]
commands=[] if '--browser-only' in sys.argv else [[sys.executable,'tools/build.py'],['npm','run','check'],['npm','test']]
commands.append([sys.executable,'-u','tests/browser/test_app.py'])
commands.append([sys.executable,'-u','tests/browser/test_delivery.py'])
commands.append([sys.executable,'-u','tests/browser/test_failure_feedback.py'])
commands.append([sys.executable,'-u','tests/browser/test_review.py'])
commands.append([sys.executable,'-u','tests/browser/test_review_integrity.py'])
commands.append([sys.executable,'-u','tests/browser/test_library_discovery.py'])
commands.append([sys.executable,'-u','tests/browser/test_learning_flow.py'])
commands.append([sys.executable,'-u','tests/browser/test_mobile.py'])
commands.append([sys.executable,'-u','tests/browser/test_ui_redesign.py'])
for cmd in commands:
 print('Running',' '.join(cmd),flush=True);subprocess.run(cmd,cwd=R,check=True)
if '--browser-only' not in sys.argv:
 from release_manifest import write
 write()
print('All requested checks passed; human listening and device acceptance remain separate.')
