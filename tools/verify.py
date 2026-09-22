"""Run checks with the selected Python environment (including browser dependencies)."""
from pathlib import Path
import subprocess,sys
R=Path(__file__).resolve().parents[1]
BROWSER=['test_smoke.py','test_all_units.py','test_quality.py','test_audio_loop.py','test_upgrade.py','test_curriculum.py','test_delivery.py']
commands=[] if '--browser-only' in sys.argv else [[sys.executable,'tools/build.py'],['npm','run','check'],['npm','test'],[sys.executable,'tools/check_content.py','--decode'],[sys.executable,'tests/tooling/test_audio_tools.py']]
commands += [[sys.executable,'-u','tests/browser/'+name] for name in BROWSER]
for cmd in commands:
 print('Running',' '.join(cmd),flush=True);subprocess.run(cmd,cwd=R,check=True)
if '--browser-only' not in sys.argv:
 from release_manifest import write
 write()
print('All requested checks passed; human/device acceptance remains separate.')
