"""Generate the Tide Press seal at every standard macOS icon scale."""
from PIL import Image, ImageDraw, ImageFilter
import math,sys
from pathlib import Path
out=Path(sys.argv[1])
out.mkdir(exist_ok=True)
mask=Image.new('L',(1024,1024))
ImageDraw.Draw(mask).rounded_rectangle((100,96,923,919),radius=184,fill=255)
shadow=Image.new('RGBA',mask.size,(29,32,31,0))
shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(21)).point(lambda n:n*.27))
icon=Image.new('RGBA',mask.size)
icon.alpha_composite(shadow,(0,14))
art=Image.new('RGBA',mask.size,'#b33822')
p=ImageDraw.Draw(art)
for i in range(1024):
    p.line((0,i,1023,i),fill=(206-i//21,68-i//37,38-i//67))
p.ellipse((542,212,730,400),fill='#ffedc5')
for i in range(3):
    path=[(x,506+i*111-round(53*math.sin((x-190)*2*math.pi/644))) for x in range(188,837)]
    p.line(path,fill='#ffedc5',width=45)
    for x,y in (path[0],path[-1]):
        p.ellipse((x-22,y-22,x+22,y+22),fill='#ffedc5')
art.putalpha(mask)
icon.alpha_composite(art)
for n in (16,32,128,256,512):
    for scale,suffix in ((1,''),(2,'@2x')):
        icon.resize((n*scale,n*scale),Image.Resampling.LANCZOS).save(out/f'icon_{n}x{n}{suffix}.png')
