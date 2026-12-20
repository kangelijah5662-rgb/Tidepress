from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page()
    p.goto((root/'release/潮刻.html').as_uri())
    p.click('[data-act=export]')
    with p.expect_download() as d:p.click('[data-act=out-weave]')
    d.value.save_as(root/'release/小岞，潮生-织谱.png')
    print(p.evaluate("""async()=>{
    const log=[]
    for(const [i,s] of Tide.presets.entries()){
      if(i===3){s.title='海'.repeat(96);s.tracks.forEach((t,j)=>t.values=t.values.map((_,k)=>Math.abs(Math.sin(j+k))))}
      const blob=await Weave.png(s),img=await createImageBitmap(blob)
      for(const [w,q] of [[2400,1],[1440,.72],[1080,.6],[960,.65],[720,.8]]){
        const c=document.createElement('canvas');c.width=w;c.height=Math.round(w/1.5)
        const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,c.width,c.height)
        const file=await new Promise(r=>c.toBlob(r,'image/jpeg',q))
        try{const restored=await Card.read(file);for(const k of Object.keys(s))if(JSON.stringify(restored[k])!==JSON.stringify(s[k]))throw Error(k);log.push([i,w,'PASS'])}
        catch(e){if(w>=1080)throw e;log.push([i,w,e.message])}
      }
    }
    return log
    }"""))
    b.close()
