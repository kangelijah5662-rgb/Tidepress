"""Offline rehearsal sheets. Requires Playwright, Chrome and Poppler pdfinfo."""
import os
from pathlib import Path
import re
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    out = Path(os.environ.get("TIDE_PRINT_TEST_DIR", tmp)).resolve()
    out.mkdir(parents=True, exist_ok=True)
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 990, "height": 1250})
    page.add_script_tag(path=str(root / "score.js"))
    page.add_script_tag(path=str(root / "printable.js"))
    page.evaluate("""() => {
        const first=Score.make('小岞，潮生')
        const second=Score.make('海'.repeat(96),2)
        second.tracks.forEach(t=>t.values.fill(1))
        second.tracks[1].mute=true
        const last=Score.make('余音 <img src=x onerror=alert(1)> & </script>',1)
        last.title='余音 <img src=x onerror=alert(1)> & </script>'
        last.tracks.forEach(t=>t.values.fill(0))
        window.single=first
        window.song={title:'潮汐的三次回信',fade:1.5,rows:[
          {score:first,repeat:2},{score:second,repeat:1},{score:last,repeat:3}
        ]}
    }""")
    assert "段落" in page.evaluate("""()=>{try{Printable.make({rows:[]})}catch(e){return e.message}}""")
    for name in ("single", "song"):
        result = page.evaluate("""async name=>{
          const input=window[name],blob=Printable.make(input)
          return {html:await blob.text(),type:blob.type,
             counts:(input.rows||[{score:input}]).map(r=>Score.events(r.score).length)}
        }""", name)
        assert result["type"] == "text/html;charset=utf-8"
        path = out / (name + ".html")
        path.write_text(result["html"], encoding="utf-8")
        target = browser.new_page(viewport={"width": 990, "height": 1250})
        errors, external = [], []
        target.on("pageerror", lambda e: errors.append(str(e)))
        target.on("request", lambda r: external.append(r.url) if r.url.startswith("http") else None)
        target.goto(path.as_uri())
        n = len(result["counts"])
        assert target.locator("article").count() == n
        assert target.locator(".beat").count() == 128*n
        assert target.locator("img").count() == 0
        assert target.evaluate("""()=>Array.from(document.querySelectorAll('article'),a=>
          [...a.querySelectorAll('.beat')].reduce((sum,b)=>sum+Number(b.dataset.count),0))""") == result["counts"]
        target.locator(".beat[data-count]:not([data-count='0'])").first.click()
        assert target.locator("dialog").is_visible()
        assert "拍内 +" in target.locator("dialog p").inner_text()
        target.locator("dialog button").click()
        target.evaluate("window.print=()=>window.didPrint=true")
        target.locator("nav button").click()
        assert target.evaluate("Boolean(window.didPrint)")
        if n > 1:
            assert "共奏 3 遍" in target.locator("article").last.inner_text()
            assert target.locator("article").last.locator(".rest").count() == 128
            assert target.locator("article").nth(1).locator(".off").count() == 32
            assert target.locator("article").nth(1).locator(".beat[data-count='5']").count() == 1
        target.emulate_media(media="print")
        assert not target.locator("nav").is_visible()
        assert target.evaluate("""()=>Array.from(document.querySelectorAll('article')).every(a=>{
          const inside=(node,box)=>{let n=node.getBoundingClientRect(),b=box.getBoundingClientRect()
            return n.top>=b.top-1 && n.bottom<=b.bottom+1 && n.left>=b.left-1 && n.right<=b.right+1}
          return inside(a.querySelector('h1'),a.querySelector('.title')) &&
            inside(a.querySelector('footer'),a) &&
            a.querySelector('aside').getBoundingClientRect().top>=a.querySelector('.systems').getBoundingClientRect().bottom &&
            [...a.querySelectorAll('.slot span')].every(s=>inside(s,s.closest('.beat')))
        })""")
        pdf = out / (name + ".pdf")
        target.pdf(path=pdf, prefer_css_page_size=True, print_background=True)
        info = subprocess.check_output(["pdfinfo", str(pdf)], text=True)
        assert re.search(r"Pages:\s+"+str(n)+r"\b", info), info
        assert re.search(r"Page size:\s+59[45].*x 84[12]", info), info
        assert not errors and not external, (errors, external)
        target.close()
        print(name, n, "A4 pages", result["counts"], "attacks")
    browser.close()
