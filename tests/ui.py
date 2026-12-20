from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,json,wave
root=Path(__file__).resolve().parents[1];out=root/'release'
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 browser=pw.chromium.launch(channel='chrome');p=browser.new_page(viewport=dict(width=1440,height=950));p.set_default_timeout(10000)
 errors=[];p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
 p.goto((out/'潮刻.html').as_uri());p.wait_for_timeout(900)
 p.screenshot(path=str(out/'工坊.png'),full_page=True)
 def act(a):p.locator('[data-act="'+a+'"]').first.click()
 def state():return p.evaluate('Tide.current()')
 orig=state();print(orig['title'])
 act('play');p.wait_for_timeout(500);assert p.evaluate('Sound.beat()')>0;act('play');act('reset')
 act('track1');r=p.locator('#sea').bounding_box();p.mouse.move(r['x']+30,r['y']+r['height']*.6);p.mouse.down();p.mouse.move(r['x']+500,r['y']+r['height']*.55,steps=10);p.mouse.up();assert state()!=orig
 act('undo');assert state()==orig;act('redo');assert state()!=orig;act('undo')
 act('island');p.locator('#angle').fill('180');assert state()!=orig;p.keyboard.press('Escape');act('undo');assert state()==orig
 act('settings');p.locator('#bpm').fill('120');assert state()['bpm']==120;p.keyboard.press('Escape');act('undo')
 act('book');act('save');p.keyboard.press('Escape')
 def export(kind,path):
  act('export')
  with p.expect_download(timeout=40000) as d:act('out-'+kind)
  d.value.save_as(path)
 for k in ['png','wav','mid','json']:export(k,out/('小岞，潮生.'+k))
 with wave.open(str(out/'小岞，潮生.wav')) as f:assert f.getnchannels()==2 and abs(f.getnframes()/f.getframerate()-1920/orig['bpm'])<.001
 import zipfile
 archive=Path(tmp)/'stems.zip';export('zip',archive)
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None and len(z.namelist())==6
  for n in z.namelist()[:4]:
   with wave.open(z.open(n)) as w:assert w.getnframes()==round(44100*1920/orig['bpm'])
 act('record');p.wait_for_timeout(1700)
 with p.expect_download() as d:act('record')
 d.value.save_as('/tmp/tide-live.wav');act('play')
 act('compose');p.fill('#verse','听海 </script> 🌊');p.press('#verse','Enter');new=state();assert new!=orig
 p.reload();assert state()==new
 export('html',Path(tmp)/'share.html');p.goto((Path(tmp)/'share.html').as_uri());assert state()==new
 p.set_input_files('#file',out/'小岞，潮生.png');p.wait_for_timeout(350);assert state()==orig
 p.set_viewport_size(dict(width=390,height=844));p.wait_for_timeout(400);p.screenshot(path='/tmp/tidemobile.png',full_page=True)
 assert p.evaluate('document.documentElement.scrollWidth')==390
 assert not errors,errors
 print('UI PASS');browser.close()
