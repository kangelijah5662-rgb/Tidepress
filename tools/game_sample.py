"""Export a second score for the game's runtime ZIP loader."""
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import json
out=Path(__file__).resolve().parents[1]/'release'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(offline=True)
    p.goto((out/'潮刻.html').as_uri())
    p.click('[data-act=book]');p.click('[data-act=preset1]')
    p.click('[data-act=export]')
    with p.expect_download(timeout=90000) as f:p.click('[data-act=out-zip]')
    path=out/'风车转过北岸-漫游分轨.zip'
    f.value.save_as(path)
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert json.loads(z.read('score.json'))['score']==p.evaluate('Tide.current()')
    b.close()
