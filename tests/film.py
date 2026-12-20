from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page();p.on('pageerror',lambda e:print(e));p.on('console',lambda m:print(m.text))
    p.goto((root/'release/潮刻.html').as_uri())
    for act in ['wide','tall']:
        p.click('[data-act=export]')
        with p.expect_download(timeout=120000) as d:p.click('[data-act='+act+']')
        f=root/'release'/d.value.suggested_filename
        d.value.save_as(f)
        streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(f)]))['streams']
        assert [s['codec_name'] for s in streams]==['h264','aac']
        assert all(abs(float(s['duration'])-1920/74)<.06 for s in streams)
        subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(f),'-f','null','-'],check=True)
        print(f,[(s['codec_name'],s['duration']) for s in streams],flush=True)
    b.close()
