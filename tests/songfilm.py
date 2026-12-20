from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess
root=Path(__file__).resolve().parents[1];out=root/'release'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page()
    p.on('pageerror',lambda e:print(e));p.on('console',lambda m:print(m.text))
    p.on('download',lambda d:d.save_as(out/'走到灯亮.mp4'))
    p.goto((out/'潮刻.html').as_uri())
    p.click('[data-act=book]');p.click('[data-act=journey]');p.click('#listenEdit')
    p.click('[data-ar=movie]');p.wait_for_timeout(400)
    print(p.inner_text('#ar-status'),flush=True)
    p.wait_for_function("!document.querySelector('[data-ar=cancel]')",timeout=600000)
    print(p.inner_text('#ar-status'),flush=True)
    assert '已生成' in p.inner_text('#ar-status')
    p.wait_for_timeout(1200)
    b.close()
subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out/'走到灯亮.mp4'),'-f','null','-'],check=True)
