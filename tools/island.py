"""Aggregate only. Source and attribution in README."""
import csv,math,json,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
rows=list(csv.DictReader(open(root.parent/'XiaozuoV3/reference/houses.csv')))
points=[(float(r['east']),float(r['south']),float(r['area_m2'])) for r in rows]
out=[]
for a in range(0,360,5):
 t=math.radians(a)
 p=sorted((x*math.sin(t)-y*math.cos(t),x*math.cos(t)+y*math.sin(t),s) for x,y,s in points)
 lo,hi=p[0][0],p[-1][0]
 bins=[[] for _ in range(32)]
 for x,y,s in p:bins[min(31,int(32*(x-lo)/(hi-lo)))].append((y,s))
 curves=[]
 for b in bins:
  ys=[y for y,s in b] or [0]
  curves.append([math.log1p(sum(s for y,s in b)),sum(ys)/len(ys),math.sqrt(max(ys)-min(ys)),len(b)**.5])
 def norm(v):
  v=[.2*v[max(0,i-1)]+.6*n+.2*v[min(31,i+1)] for i,n in enumerate(v)]
  return [round(255*(x-min(v))/(max(v)-min(v))) for x in v]
 out.append(list(map(norm,zip(*curves))))
(root/'island.js').write_text('// Che et al., 3D-GloBFP CC BY 4.0, aggregated by tools/island.py\nwindow.Island='+json.dumps(out,separators=(',',':'))+';\n')
print(len(rows))
# A coarse density map, with no individual building records in the app.
from collections import Counter
grid=Counter((round(x/48),round(y/48)) for x,y,_ in points)
with (root/'island.js').open('a') as f:
 f.write('window.Density='+json.dumps([[x,y,n] for (x,y),n in sorted(grid.items())],separators=(',',':'))+';\n')
