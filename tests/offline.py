"""Check offline operation, malformed imports, small screens and recording."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile, wave, array
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as d:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(offline=True)
    requests=[]
    p.on('request',lambda r:requests.append(r.url))
    p.goto((root/'release/潮刻.html').as_uri())
    for width in [320,360,390,650,651,768,1024,1440,1920]:
        p.set_viewport_size(dict(width=width,height=860))
        assert p.evaluate('document.documentElement.scrollWidth')<=width,width
    original=p.evaluate('Tide.current()')
    data=bytearray((root/'release/小岞，潮生.png').read_bytes())
    data[data.index(b'tpSc')+10]^=1
    p.set_input_files('#file',dict(name='bad.png',mimeType='image/png',buffer=bytes(data)))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('损坏')")
    assert p.evaluate('Tide.current()')==original
    for i in range(2):
        p.click('#record');p.wait_for_timeout(1200)
        with p.expect_download() as download:p.click('#record')
        f=Path(d)/'live.wav';download.value.save_as(f)
        with wave.open(str(f)) as w:
            assert w.getnchannels()==2 and w.getnframes()>w.getframerate()
            pcm=array.array('h',w.readframes(w.getnframes()))
            assert 1000<max(pcm)<32767
    assert not any(u.startswith(('http:','https:')) for u in requests)
    print('Offline, widths, damaged PNG and two consecutive stereo recordings passed')
    b.close()
