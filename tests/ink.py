from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page()
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'release/潮刻.html').as_uri())
    p.click('[data-act=route]');p.click('#routeApply')
    before=p.evaluate('Score.events(Tide.current())')
    for ink in [1,2,3,0]:
        p.locator('[data-act=settings]').first.click();p.select_option('#ink',str(ink));p.keyboard.press('Escape')
        p.wait_for_timeout(150);p.locator('.print').screenshot(path='/tmp/ink%d.png'%ink)
        s=p.evaluate('Tide.current()');assert s.get('ink',0)==ink
        assert p.evaluate('Score.events(Tide.current())')==before
        assert p.evaluate('async()=>Card.read(await Weave.png(Tide.current()))')==s
    assert not errors,errors
    print('Four print palettes, route and score preservation PASS')
    b.close()
