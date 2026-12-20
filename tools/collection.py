"""Render and verify one original editable postcard, loop and MIDI per chapter."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import wave, json, shutil
root = Path(__file__).resolve().parents[1]
out = root / 'release'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page()
    page.goto((out/'潮刻.html').as_uri())
    for i, score in enumerate(page.evaluate('Tide.presets')):
        folder = out/'四首原曲'/('%02d '%(i+1)+score['title'])
        folder.mkdir(parents=True, exist_ok=True)
        if i:
            page.click('[data-act=book]')
            page.click('[data-act=preset%d]'%i)
        for ext in ['png','wav','mid','json','html']:
            file = folder/(score['title']+'.'+ext)
            if not i and ext!='html':
                shutil.copyfile(out/file.name,file)
                continue
            page.click('[data-act=export]')
            with page.expect_download(timeout=60000) as download:
                page.click('[data-act=out-'+ext+']')
            download.value.save_as(file)
        assert json.loads(next(folder.glob('*.json')).read_text())['score']==score
        with wave.open(str(next(folder.glob('*.wav')))) as w:
            assert w.getnframes()==round(44100*1920/score['bpm'])
            assert w.getnchannels()==2
        assert next(folder.glob('*.mid')).read_bytes().startswith(b'MThd')
        page.click('[data-act=book]')
        page.click('[data-act=preset%d]'%((i+1)%4))
        page.set_input_files('#file',next(folder.glob('*.png')))
        page.wait_for_function('i=>Tide.current().title===Tide.presets[i].title',arg=i)
        assert page.evaluate('Tide.current()')==score
        check=browser.new_page()
        check.goto(next(folder.glob('*.html')).as_uri())
        assert check.evaluate('Tide.current()')==score
        check.close()
        print(score['title'], 'PASS',flush=True)
    browser.close()
