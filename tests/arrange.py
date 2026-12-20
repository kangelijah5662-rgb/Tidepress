"""Exercise the arranger in the release page, injecting current source for pre-build tests."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,tempfile,wave,sys
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw,tempfile.TemporaryDirectory() as td:
    d=Path(td)
    browser=pw.chromium.launch(channel='chrome')
    p=browser.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(25000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'release/潮刻.html').as_uri())
    def start():
        if '--built' in sys.argv:
            p.locator('[data-act=arrange]').click()
        else:
            p.add_style_tag(path=root/'arrange.css')
            p.add_script_tag(path=root/'arrange.js')
            p.evaluate("""()=>Arrange.open({current:Tide.current,presets:Tide.presets,shelf:()=>[Tide.current()],load:s=>window.loaded=s,toast:()=>{},stop:()=>{},download:(file,name)=>{let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(file);a.click()}})""")
    def act(a):p.locator('[data-ar="'+a+'"]').first.click()
    def export(a,path):
        with p.expect_download() as f:act(a)
        f.value.save_as(path)
    start()
    assert p.locator('#ar-list li').count()==1
    p.fill('#ar-title','岛上的两段')
    p.select_option('#ar-source','2');act('add');act('down')
    p.locator('#ar-list select').first.select_option('2')
    p.select_option('#ar-fade','2')
    assert p.evaluate("document.querySelector('#arranger').scrollWidth<=document.querySelector('#arranger').clientWidth")
    export('json',d/'song.json')
    song=json.loads((d/'song.json').read_text())
    assert [r['repeat'] for r in song['rows']]==[2,1] and song['fade']==2
    act('remove');assert p.locator('#ar-list li').count()==1
    act('undo');assert p.locator('#ar-list li').count()==2
    p.reload();start()
    assert p.input_value('#ar-title')=='岛上的两段'
    assert p.locator('#ar-list li').count()==2
    bad={**song,'rows':song['rows']*10}
    (d/'bad.json').write_text(json.dumps(bad))
    p.set_input_files('#ar-file',d/'bad.json')
    p.wait_for_function("document.querySelector('#ar-status').textContent.includes('无法打开')")
    assert p.locator('#ar-list li').count()==2
    act('remove')
    p.set_input_files('#ar-file',d/'song.json')
    p.wait_for_function("document.querySelectorAll('#ar-list li').length===2")
    p.evaluate("""()=>{let old=Sound.wav;window.calls=0;Sound.wav=async(...args)=>{calls++;await new Promise(r=>setTimeout(r,350));return old(...args)}}""")
    act('play');act('cancel')
    assert '已取消' in p.inner_text('#ar-status')
    p.evaluate('window.calls=0')
    act('play')
    p.wait_for_function("document.querySelector('#ar-audio').currentTime>0")
    p.evaluate("document.querySelector('#ar-audio').currentTime=38")
    p.wait_for_function("document.querySelector('#ar-where').textContent.includes('⇄')")
    export('wav',d/'song.wav')
    assert p.evaluate('window.calls')==2
    n=sum(round(44100*1920/r['score']['bpm'])*r['repeat'] for r in song['rows'])-88200
    with wave.open(str(d/'song.wav')) as w:
        assert w.getnframes()==n and w.getnchannels()==2 and w.getframerate()==44100
        assert w.readframes(1)==bytes(4)
        w.setpos(n-1);assert w.readframes(1)==bytes(4)
        w.setpos(20*44100);assert any(w.readframes(44100))
    p.screenshot(path='/tmp/tide-arrange-mobile.png')
    p.set_viewport_size(dict(width=1280,height=900))
    p.screenshot(path='/tmp/tide-arrange.png')
    act('replace');act('edit')
    assert not p.locator('#arranger').is_visible()
    assert not errors,errors
    print('Arrangement PASS',n,'stereo frames')
    browser.close()
