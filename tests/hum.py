from pathlib import Path
from playwright.sync_api import sync_playwright
import array,math,tempfile,wave,random
root=Path(__file__).resolve().parents[1]
notes=[57,60,62,64,67,69,72,None]*4
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    random.seed(42)
    pcm=array.array('h')
    for midi in notes:
        phase=0
        for i in range(6000):
            phase+=2*math.pi*440*2**(((midi or 60)-69+.11*math.sin(i/650))/12)/24000
            x=(math.sin(phase)+.42*math.sin(2*phase)+.17*math.sin(3*phase)) if midi else 0
            pcm.append(round(13000*x+random.uniform(-35,35)))
    path=Path(tmp)/'voice.wav'
    with wave.open(str(path),'wb') as w:
        w.setparams((1,2,24000,0,'NONE',''));w.writeframes(pcm.tobytes())
    b=pw.chromium.launch(channel='chrome');p=b.new_page(offline=True)
    p.goto((root/'release/潮刻.html').as_uri())
    original=p.evaluate('Tide.current()')
    p.click('[data-act=compose]');p.click('[data-act=hum]');p.set_input_files('#humFile',path)
    p.wait_for_function("document.querySelector('#humStatus').textContent.includes('28 / 32')")
    p.click('#humHear');p.wait_for_timeout(450);assert p.evaluate('Sound.beat()')>0
    p.click('#humApply');s=p.evaluate('Tide.current()')
    values=s['tracks'][0]['values']
    assert values[:7]==sorted(values[:7]) and len(set(values[:7]))>=6 and values[7::8]==[0]*4
    assert s['tracks'][1:]==original['tracks'][1:]
    p.click('[data-act=undo]');assert p.evaluate('Tide.current()')==original
    print('Offline harmonic melody, vibrato, quiet gaps, preview, apply and undo PASS')
    b.close()
