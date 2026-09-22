"""Compile standard ES modules into the standalone, network-free release."""
from pathlib import Path
import subprocess
from check_content import check
R=Path(__file__).resolve().parents[1]
def build():
 check()
 subprocess.run(['node','tools/bundle.mjs'],cwd=R,check=True)
 scripts=(R/'build/app.js').read_text().replace('</script','<\\/script')
 styles=(R/'build/app.css').read_text()
 shell=(R/'src/app/document.html').read_text()
 (R/'index.html').write_text(shell.replace('<!-- STYLES -->','<style>'+styles+'</style>').replace('<!-- SCRIPTS -->','<script>'+scripts+'</script>'))
 (R/'index.dev.html').write_text(shell.replace('<!-- STYLES -->','<link rel="stylesheet" href="build/app.css">').replace('<!-- SCRIPTS -->','<script src="build/app.js"></script>'))
 print('Built offline index.html:',(R/'index.html').stat().st_size,'bytes')
if __name__=='__main__':build()
