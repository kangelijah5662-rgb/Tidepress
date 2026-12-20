from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--autoplay-policy=no-user-gesture-required'])
    p=b.new_page();p.goto((root/'release/潮刻.html').as_uri())
    peak=p.evaluate("""async()=>{
      const s=Tide.current();s.bpm=60
      s.tracks.forEach((t,i)=>{t.mute=i!==2;t.values.fill(.5)})
      const bus=await Sound.tap(),meter=bus.context.createAnalyser()
      bus.connect(meter);await Sound.start(s,1.5)
      await new Promise(r=>setTimeout(r,250))
      const data=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(data)
      Sound.stop();return Math.max(...data)
    }""")
    assert peak>.001,peak
    print('Sustained note after seek PASS',peak)
    b.close()
