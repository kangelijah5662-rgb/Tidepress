"""Playwright regression of step editing. Pass --built to test the wired release."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parents[1]
built='--built' in sys.argv
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    p=browser.new_page(viewport={'width':1280,'height':920},has_touch=True)
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'release/潮刻.html').as_uri())
    if not built:
        p.add_style_tag(path=root/'keys.css')
        p.add_script_tag(path=root/'keys.js')
    def start():
        if built:p.get_by_role('button',name='精修',exact=True).click()
        else:p.evaluate("""()=>Keys.open({current:Tide.current,selected:0,apply:(s,t)=>window.commit={s,t}})""")
    def act(a):p.locator('[data-ky="'+a+'"]').click()
    def step(i):return p.locator('[data-step="'+str(i)+'"]')
    def key(i):return p.locator('[data-pad="'+str(i)+'"]')
    def selected(i):return step(i).get_attribute('aria-pressed')=='true'
    def labels():return p.locator('#ky-roll em').all_text_contents()
    original=p.evaluate('Tide.current()')
    start()
    p.screenshot(path='/tmp/tide-keys.png')
    before=labels()
    assert len(before)==32 and selected(0)
    act('clear');assert labels()==['—']*32
    key(0).tap();assert selected(1) and labels()[0]==key(0).locator('b').inner_text()
    p.keyboard.press('s');assert selected(2)
    p.keyboard.press('Delete');assert selected(3)
    key(11).click();assert selected(4)
    step(0).click();act('copy');step(8).click();act('paste')
    assert labels()[:4]==labels()[8:12]
    seq=labels()
    act('reverse');assert labels()==seq[::-1]
    act('undo');assert labels()==seq
    act('redo');assert labels()==seq[::-1]
    act('reverse');act('left');act('right');assert labels()==seq
    act('up');assert labels()[0]==seq[1] and labels()[2]=='—'
    act('undo');assert labels()==seq
    p.keyboard.press('End');act('rest');assert selected(0)
    act('write');key(3).tap();assert selected(0)
    act('track1');assert p.locator('[data-pad]').count()==8
    act('track2');assert p.locator('[data-pad]').count()==7
    act('track3');assert p.locator('[data-pad]').count()==6
    act('write');key(5).tap();assert selected(1)
    act('solo');act('play')
    p.wait_for_function("Sound.beat()>=1.1 && document.querySelector('.ky-playing')")
    act('play');assert p.locator('.ky-playing').count()==0
    assert p.evaluate('Tide.current()')==original
    p.keyboard.press('Escape')
    assert p.evaluate('Tide.current()')==original
    assert not p.locator('#keys-editor').is_visible()
    p.set_viewport_size({'width':360,'height':780})
    start();assert labels()==before
    p.screenshot(path='/tmp/tide-keys-mobile.png')
    assert p.evaluate("document.querySelector('#keys-editor').scrollWidth<=document.querySelector('#keys-editor').clientWidth")
    act('clear');key(0).tap();act('track3');act('clear');key(5).tap();act('apply')
    final=p.evaluate('Tide.current()' if built else 'commit.s')
    assert final['tracks'][0]['values'][0]>0 and final['tracks'][3]['values'][1]==.96
    assert final['tracks'][1:3]==original['tracks'][1:3]
    if built:
        p.locator('[data-act=undo]').click()
        assert p.evaluate('Tide.current()')==original
    else:assert p.evaluate('commit.t')==3
    assert not errors,errors
    print('Keys PASS')
    browser.close()
