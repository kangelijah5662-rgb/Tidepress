from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,re
root=Path(__file__).resolve().parents[1];out=root/'release'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page(offline=True)
    p.goto((out/'潮刻.html').as_uri())
    p.click('[data-act=featured]');p.click('#listenEdit')
    for act,name in [('midi','走到灯亮.mid'),('print','走到灯亮-排练谱.html')]:
        with p.expect_download() as f:p.click('[data-ar='+act+']')
        f.value.save_as(out/name)
    assert (out/'走到灯亮.mid').read_bytes().startswith(b'MThd')
    p.goto((out/'走到灯亮-排练谱.html').as_uri())
    assert p.locator('article').count()==6
    pdf=out/'走到灯亮-排练谱.pdf'
    p.pdf(path=pdf,prefer_css_page_size=True,print_background=True)
    assert re.search(r'Pages:\s+6\b',subprocess.check_output(['pdfinfo',str(pdf)],text=True))
    b.close()
