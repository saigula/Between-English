"""Create a portable, no-dependency HTML file from source. No network access required."""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'index.dev.html').read_text()
css=(ROOT/'src/styles.css').read_text()
html=html.replace('<link rel="stylesheet" href="src/styles.css">','<style>'+css+'</style>')
for name in ['content','audio','visuals','engine','app']:
    script=(ROOT/'src'/f'{name}.js').read_text().replace('</script','<\\/script')
    html=html.replace(f'<script src="src/{name}.js"></script>','<script>\n'+script+'\n</script>')
(ROOT/'index.html').write_text(html)
print('Portable index.html:',(ROOT/'index.html').stat().st_size,'bytes')
