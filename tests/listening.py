from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'release'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page(offline=True)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((out/'潮刻.html').as_uri())
    p.click('[data-act=book]');p.click('[data-act=journey]');p.click('#listenEdit')
    with p.expect_download() as d:p.click('[data-ar=album]')
    file=out/'走到灯亮.html';d.value.save_as(file)
    p.goto(file.as_uri());p.wait_for_selector('#listenStart')
    p.screenshot(path=str(out/'组曲预览.png'))
    p.click('#listenStart')
    p.wait_for_function("document.querySelector('.listening audio').currentTime>0",timeout=90000)
    p.locator('#chapters button').nth(3).click()
    assert p.evaluate("document.querySelector('.listening audio').currentTime")>60
    p.click('#listenEdit');assert p.locator('#ar-list li').count()==6
    assert not errors,errors
    print('Portable album, offline playback, chapter seeking and re-edit PASS')
    b.close()
