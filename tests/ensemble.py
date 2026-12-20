"""Exercise real Web Audio, then drive a deterministic clock through scoring boundaries."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
built='--built' in sys.argv
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    p=browser.new_page(viewport={'width':1280,'height':920},has_touch=True)
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'release/潮刻.html').as_uri())
    if not built:
        p.add_style_tag(path=root/'ensemble.css')
        p.add_script_tag(path=root/'ensemble.js')
    orig=p.evaluate('Tide.current()')
    if built:p.click('[data-act=ensemble]')
    else:p.evaluate('Ensemble.open(Tide.current())')
    p.screenshot(path='/tmp/tide-ensemble.png')
    p.click('#eg-start')
    p.wait_for_function('Sound.beat()>32.1')
    assert p.locator('#eg-bar').evaluate('e=>e.value')>0
    p.click('#eg-start')
    p.wait_for_function('Sound.beat()>=28&&Sound.beat()<29')
    p.click('#eg-reset')
    p.keyboard.press('Escape')
    assert p.evaluate('Tide.current()')==orig
    p.set_viewport_size({'width':360,'height':760})
    p.evaluate("""()=>{
      window.fake=28;window.updates=[];window.ticks=[]
      window.Sound={start:async(s,b)=>{fake=b;updates.push(s)},stop:()=>{},beat:()=>fake,
        update:s=>updates.push(s),preview:async(t,m)=>ticks.push(m)}
      window.Score={...Score,events:()=>[0,1,2,3].map((track,i)=>({track,beat:2*i,midi:60,velocity:.8,duration:1}))}
      const s=Tide.current();s.bpm=60;Ensemble.open(s)
    }""")
    assert p.evaluate("document.querySelector('#ensemble-game').scrollWidth<=document.querySelector('#ensemble-game').clientWidth")
    p.screenshot(path='/tmp/tide-ensemble-mobile.png')
    p.select_option('#eg-speed','65')
    assert '39 BPM' in p.inner_text('#eg-tempo')
    p.select_option('#eg-speed','100')
    p.locator('#eg-offset').fill('100')
    p.click('#eg-start')
    def advance(b):
        p.evaluate('b=>window.fake=b',b)
        p.wait_for_timeout(65)
    for beat in [29,30,31,31.94]:advance(beat)
    assert p.evaluate('ticks.length')==4
    assert p.evaluate('updates[0].tracks.every(t=>t.mute)&&updates[1].tracks.some(t=>!t.mute)')
    advance(32.1);p.keyboard.press('d')
    advance(34.1);p.locator('[data-lane="1"]').tap()
    advance(36.1);p.keyboard.press('j')
    advance(38.1);p.keyboard.press('k')
    assert p.inner_text('#eg-points')=='10000'
    advance(63.9);advance(64.3)
    assert p.inner_text('#eg-best')=='10000' and '最高连击 4' in p.inner_text('#eg-result')
    assert p.evaluate('updates.at(-1).tracks.every(t=>t.values.every(v=>!v))')
    p.click('#eg-start')
    advance(32.18);p.keyboard.press('d')
    assert p.inner_text('#eg-judge')=='贴近'
    advance(34.23);p.keyboard.press('f')
    assert p.inner_text('#eg-judge')=='擦边'
    advance(36.1);p.keyboard.press('k')
    advance(64.3)
    assert p.inner_text('#eg-points')=='02375'
    assert '漏拍 2' in p.inner_text('#eg-result') and '多按 1' in p.inner_text('#eg-result')
    p.click('#eg-exit')
    p.evaluate('()=>{let s=Tide.current();s.tracks.forEach(t=>t.mute=true);Ensemble.open(s)}')
    assert p.is_disabled('#eg-start')
    p.keyboard.press('Escape')
    assert p.evaluate('Tide.current()')==orig
    assert not errors,errors
    browser.close()
    print('Ensemble PASS')
