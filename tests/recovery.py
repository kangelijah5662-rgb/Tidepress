from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page()
    p.goto((root/'release/潮刻.html').as_uri())
    p.evaluate("""()=>{localStorage.setItem('tidepress.v1','broken draft');localStorage.setItem('tidepress.books',JSON.stringify(['broken song',Card.pack(Tide.current())]))}""")
    p.reload()
    assert p.evaluate("localStorage.getItem('tidepress.v1')")=='broken draft'
    p.click('[data-act=book]');p.click('[data-act=save]')
    assert p.locator('#list .row').count()==2
    p.click('[data-act=preset1]')
    assert p.evaluate("""()=>{const a=Object.keys(localStorage).filter(k=>k.startsWith('tidepress.recovery')).map(k=>localStorage[k]);return a.includes('broken draft')&&a.some(x=>x.includes('broken song'))}""")
    print('Recovery PASS')
    b.close()
