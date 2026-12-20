from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page()
    p.goto((root/'release/潮刻.html').as_uri())
    before=p.evaluate('Tide.current()')
    p.click('#routeButton');p.click('#around');p.click('#routePlay');p.wait_for_timeout(450)
    assert p.evaluate('Sound.beat()')>0
    p.screenshot(path='/tmp/tide-route.png')
    p.click('#reversePath');p.click('#routeApply')
    s=p.evaluate('Tide.current()');assert len(s['route'])==64 and s['tracks']!=before['tracks']
    restored=p.evaluate('async()=>Card.read(await Weave.png(Tide.current()))')
    assert restored==s
    p.click('#routeButton');p.click('#noPath');p.click('#routeApply')
    assert p.evaluate('Tide.current()')==before
    p.click('[data-act=undo]');assert p.evaluate('Tide.current()')==s
    p.reload();assert p.evaluate('Tide.current()')==s
    print('Route preview, reversal, weave, removal, undo and persistence passed')
    b.close()
