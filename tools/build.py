"""Build the self-contained instrument. No dependencies outside Python 3."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text()
html, count = re.subn(r'<link\s+rel="stylesheet"\s+href="([a-z]+.css)"\s*/?>',
    lambda m: '<style>' + (root / m[1]).read_text() + '</style>', html)
assert count == 4
def inline(match):
    code = (root / match[1]).read_text()
    assert '</script' not in code.lower()
    return '<script>\n' + code + '\n</script>'
html, count = re.subn(r'<script src="([^"]+)"></script>', inline, html)
assert count == 20 and ' src="' not in html
out = root / 'release'
out.mkdir(exist_ok=True)
(out / '潮刻.html').write_text(html)
