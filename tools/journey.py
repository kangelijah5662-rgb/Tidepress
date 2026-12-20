from pathlib import Path
import json, wave, subprocess
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'release'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome');p=b.new_page()
    p.on('pageerror',lambda e:print(e))
    p.goto((out/'潮刻.html').as_uri())
    p.set_input_files('#file',out/'漫游/五站足迹.json')
    p.click('#routeSuite')
    assert p.locator('#ar-list li').count()==6
    for act,name in [('json','走到灯亮.tide-song.json'),('wav','走到灯亮.wav')]:
        with p.expect_download(timeout=90000) as f:p.click('[data-ar='+act+']')
        f.value.save_as(out/name)
    song=json.loads((out/'走到灯亮.tide-song.json').read_text())
    assert song==p.evaluate('Journey.song(Route.fromWalk(ExampleWalk))')
    with wave.open(str(out/'走到灯亮.wav')) as f:print('walk to score to album PASS',f.getnframes()/44100)
    b.close()
meta=';FFMETADATA1\ntitle=走到灯亮\nalbum=潮刻 · 小岞岛声景\n'
start=0
for i,row in enumerate(song['rows']):
    s=row['score'];end=start+round(44100*1920/s['bpm'])-(66150 if i<5 else 0)
    meta+=f"[CHAPTER]\nTIMEBASE=1/44100\nSTART={start}\nEND={end}\ntitle={s['title']}\n"
    start=end
subprocess.run(['ffmpeg','-v','error','-y','-i',str(out/'走到灯亮.wav'),'-f','ffmetadata','-i','pipe:0','-map_metadata','1','-map_chapters','1','-c:a','aac','-b:a','256k',str(out/'走到灯亮.m4a')],input=meta.encode(),check=True)
