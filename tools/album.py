"""Build a chaptered listening film from the standalone instrument on macOS.
Requires Playwright Chromium, Pillow, ffmpeg and ffprobe. No network at render time.
"""
from pathlib import Path
import base64, io, json, math, random, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'release'
W,H,FPS=1280,720,24
OVERLAP=1.25
TITLE='小岞四时'
CREDIT='建筑轮廓经投影、分箱与归一化改编自 Che et al. · 3D-GloBFP · CC BY 4.0'
FONT='/System/Library/Fonts/Supplemental/'
INK='#193735'
RED='#a03b20'
PAPER='#f6e6c5'
def font(size,style=6):
    return ImageFont.truetype(FONT+'Songti.ttc',size,index=style)
def latin(size):
    return ImageFont.truetype(FONT+'Georgia.ttf',size)
def run(*args):
    subprocess.run(['ffmpeg','-v','error','-y',*map(str,args)],check=True)
def smooth(x):
    x=min(1,max(0,x))
    return x*x*(3-2*x)
def blob(page,js,index):
    return base64.b64decode(page.evaluate("""async i=>{
        const file=await ("""+js+""");
        return await new Promise((resolve,reject)=>{
          const r=new FileReader(); r.onerror=reject;
          r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(file)
        })
    }""",index))
def art(page,i):
    data=page.evaluate("""i=>{
        const c=document.createElement('canvas'); c.width=1280;c.height=720;
        Art.draw(c,Tide.presets[i],-1,-1);return c.toDataURL().split(',')[1]
    }""",i)
    return Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')
def label(im,s,i):
    d=ImageDraw.Draw(im)
    d.text((68,49),f'T I D E P R E S S     /     0{i+1}     —     0 4',font=latin(16),fill=RED)
    d.text((63,78),s['title'],font=font(63,1),fill=INK,anchor='lt')
    d.text((68,161),f"小岞四时    ·    {s['angle']}°    /    {s['mode']}    /    {s['bpm']} BPM",font=font(22),fill=INK,anchor='lt')
    return im
def endcard():
    im=Image.new('RGB',(W,H),PAPER)
    d=ImageDraw.Draw(im)
    d.text((640,199),'潮  刻',font=font(76,1),fill=RED,anchor='mm')
    d.text((640,280),'T I D E P R E S S     /     小 岞 四 时',font=font(27),fill=INK,anchor='mm')
    d.line((583,338,697,338),fill=RED,width=2)
    d.text((640,400),'琴   ·   笛   ·   弦   ·   鼓',font=font(27),fill=INK,anchor='mm')
    d.text((640,465),'潮刻作曲与合成    /    小岞岛四向建筑采样',font=font(23),fill=INK,anchor='mm')
    d.text((640,542),CREDIT,font=font(21),fill=INK,anchor='mm')
    d.text((640,582),'creativecommons.org/licenses/by/4.0/',font=latin(18),fill=INK,anchor='mm')
    return im
def height(v,t):
    f=max(0,min(1,t))*31
    i=min(30,int(f)); u=f-i; a,b=v[i:i+2]; delta=b-a
    def slope(x,z):return 0 if x*z<=0 else 2*x*z/(x+z)
    m=slope(a-v[i-1],delta) if i else delta
    n=slope(delta,v[i+2]-b) if i<30 else delta
    return a+u*(m+u*(3*delta-2*m-n+u*(m+n-2*delta)))
class Scene:
    def __init__(self,page,i):
        s=page.evaluate('i=>{const s=Tide.presets[i];return {...s,mode:Score.scales[s.scale],events:Score.events(s),ys:[0,1,2,3].map(t=>[Art.y(t,0),Art.y(t,1)])}}',i)
        self.s=s; self.im=art(page,i)
        # Shift the ink and paper together across morning, noon, dusk and rain.
        grades=[((0,0,0),(255,255,255)),((0,9,13),(250,255,249)),
                ((20,5,20),(255,216,185)),((4,10,24),(196,220,230))]
        low,high=grades[i]
        self.im=self.im.point([round(a+(b-a)*v/255) for a,b in zip(low,high) for v in range(256)])
        self.bare=self.im.crop((0,0,490,215))
        label(self.im,s,i)
        self.length=1920/s['bpm']
        rng=random.Random(s['seed'])
        self.glints=[(rng.uniform(0,W),rng.randrange(4),rng.uniform(0,6.28),rng.uniform(.5,2),rng.uniform(3,32)) for _ in range(170)]
    def y(self,j,t):
        a,b=self.s['ys'][j]
        return H*(a+(b-a)*height(self.s['tracks'][j]['values'],t))
    def frame(self,sec,opacity=1):
        im=self.im.copy()
        if opacity<1:
            im.paste(Image.blend(self.bare,im.crop((0,0,490,215)),opacity),(0,0))
        d=ImageDraw.Draw(im,'RGBA')
        t=sec/self.length; x=t*W
        for u,j,phase,speed,offset in self.glints:
            k=phase+sec*speed
            g=max(0,math.sin(k))**5
            if g<.045:continue
            xx=u+10*math.sin(k*.7)
            yy=self.y(j,xx/W)+offset+1.6*math.sin(k*.8)
            d.line((xx-6*g,yy,xx+6*g,yy),fill=(255,243,185,int(183*g)),width=2)
        # Each note leaves a spreading ring at its point of attack.
        for e in self.s['events']:
            age=(32*t-e['beat'])*60/self.s['bpm']
            if not 0<=age<1.15:continue
            u=e['beat']/32; cx=u*W; cy=self.y(e['track'],u)
            radius=5+27*age; h=radius*.46
            d.ellipse((cx-radius,cy-h,cx+radius,cy+h),outline=(255,232,166,int(205*(1-age/1.15))),width=2)
        d.line((x,239,x,H),fill=(255,243,200,187),width=2)
        for j in range(4):
            y=self.y(j,t)
            for r,col in [(14,(255,222,120,67)),(7,'#fff1c5'),(4,'#cc4024')]:
                d.ellipse((x-r,y-r,x+r,y+r),fill=col)
        return im
def build(tmp):
    with sync_playwright() as pw:
        shells=sorted((Path.home()/"Library/Caches/ms-playwright").glob("chromium_headless_shell-*/*/chrome-headless-shell"))
        browser=pw.chromium.launch(executable_path=str(shells[-1]) if shells else None)
        p=browser.new_page()
        p.goto((OUT/'潮刻.html').as_uri())
        p.wait_for_function('window.Tide?.presets?.length===4')
        scenes=[]
        for i in range(4):
            scene=Scene(p,i)
            print(scene.s['title'],scene.length,flush=True)
            scenes.append(scene)
            (tmp/f'{i}.wav').write_bytes(blob(p,'Sound.wav(Tide.presets[i],1)',i))
        browser.close()
    starts=[0]
    for s in scenes[:-1]:starts.append(starts[-1]+s.length-OVERLAP)
    duration=starts[-1]+scenes[-1].length
    # Begin each chapter at the incoming downbeat. Sample-accurate audio
    # crossfades and the picture clock share the same continuous timeline.
    meta=';FFMETADATA1\ntitle='+TITLE+'\nartist=潮刻 Tidepress\nalbum='+TITLE+'\ncomment='+CREDIT+' · https://creativecommons.org/licenses/by/4.0/\n'
    for i,s in enumerate(scenes):
        a=round(starts[i]*1000); b=round((starts+[duration])[i+1]*1000)
        meta+=f"[CHAPTER]\nTIMEBASE=1/1000\nSTART={a}\nEND={b}\ntitle={s.s['title']}\n"
    (tmp/'meta').write_text(meta)
    args=sum((['-i',tmp/f'{i}.wav'] for i in range(4)),[])
    filt=''.join(f'[{str(i) if i==0 else "a"+str(i)}][{i+1}:a]acrossfade=d={OVERLAP}:c1=qsin:c2=qsin[a{i+1}];' for i in range(3))
    filt+=f'[a3]afade=t=in:d=0.08,afade=t=out:st={duration-4}:d=4,alimiter=limit=0.94:level=false:latency=true[out]'
    run(*args,'-f','ffmetadata','-i',tmp/'meta','-filter_complex',filt,'-map','[out]','-map_metadata',4,'-map_chapters',4,'-c:a','aac','-b:a','256k','-movflags','+faststart',tmp/'audio.m4a')
    end=endcard(); paper=Image.new('RGB',(W,H),PAPER)
    cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r',str(FPS),'-i','-','-i',str(tmp/'audio.m4a'),'-map','0:v','-map','1:a','-map_metadata','1','-map_chapters','1','-c:a','copy','-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(tmp/'film.mp4')]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        for n in range(round(duration*FPS)):
            sec=n/FPS; i=max(j for j,a in enumerate(starts) if a<=sec)
            local=sec-starts[i]
            if i and local<OVERLAP:
                u=local/OVERLAP
                im=scenes[i].frame(local,smooth(2*u-1))
                im=Image.blend(scenes[i-1].frame(sec-starts[i-1],smooth(1-2*u)),im,smooth(u))
            else:
                im=scenes[i].frame(local)
            if sec<.55:im=Image.blend(paper,im,smooth(sec/.55))
            if sec>duration-5:im=Image.blend(im,end,smooth((sec-duration+5)/1.2))
            if sec>duration-.5:im=Image.blend(im,paper,smooth((sec-duration+.5)/.5))
            proc.stdin.write(im.tobytes())
        proc.stdin.close()
        if proc.wait():raise RuntimeError('video encode failed')
    for name,ext in [('film','mp4'),('audio','m4a')]:
        path=tmp/f'{name}.{ext}'
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-show_chapters','-of','json',path]))
        assert len(info['chapters'])==4 and abs(float(info['format']['duration'])-duration)<.1
        assert any(s['codec_name']=='aac' and s['channels']==2 for s in info['streams'])
        if ext=='mp4':assert any(s['codec_name']=='h264' and s['width']==W and s['height']==H for s in info['streams'])
        run('-xerror','-i',path,'-f','null','-')
        path.replace(OUT/f'{TITLE}.{ext}')
    print('Chapter starts',starts,'duration',duration)
if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:build(Path(tmp))
