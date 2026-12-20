"""Generate a fictional, navigable woodcut coastline around the real density cells."""
import json,math,random,pathlib
P=pathlib.Path(__file__).resolve().parent
g=json.loads((P.parent.parent/'island.js').read_text().split('window.Density=')[1].split(';')[0])
assert len(g)==1598 and sum(n for x,y,n in g)==7027
r=random.Random(748)
# Coordinates in a local 48 m grid. The shore and paths are fictional.
raw=[(-69,-57),(-57,-63),(-44,-59),(-29,-62),(-20,-57),(-26,-45),(-20,-36),(-8,-36),(0,-31),(3,-22),(14,-19),(21,-12),(26,-3),(37,-10),(50,-15),(62,-22),(70,-15),(60,-7),(51,0),(46,13),(37,25),(22,23),(14,20),(5,24),(-4,25),(-15,18),(-26,13),(-29,0),(-23,-12),(-31,-22),(-42,-25),(-54,-23),(-64,-31),(-69,-46)]
def xy(x,y):return [round((x+76)*12,2),round((y+68)*12,2)]
shore=[]
for a,b in zip(raw,raw[1:]+raw[:1]):
 n=math.ceil(math.dist(a,b)/1.2)
 for i in range(n):
  f=i/n
  shore.append(xy(*(u+(v-u)*f+r.uniform(-.67,.67) for u,v in zip(a,b))))
cells=[[*xy(x,y),n] for x,y,n in g]
(P/'data.gd').write_text('extends RefCounted\nconst SHORE = '+json.dumps(shore)+'\nconst CELLS = '+json.dumps(cells)+'\n')
s=['<svg xmlns="http://www.w3.org/2000/svg" width="1824" height="1200">']
def add(tag):s.append('<'+tag+'/>')
def line(x,y,u,v,col,w=1):add(f'path d="M{x:.1f} {y:.1f}L{u:.1f} {v:.1f}" stroke="#{col}" stroke-width="{w}"')
def dot(x,y,d,col):add(f'circle cx="{x:.1f}" cy="{y:.1f}" r="{d}" fill="#{col}"')
def rect(x,y,w,h,col):add(f'rect x="{x:.1f}" y="{y:.1f}" width="{w}" height="{h}" fill="#{col}"')
pts=' '.join('%s,%s'%tuple(p) for p in shore)
for w,col in [(106,'217c86'),(96,'166e7a'),(63,'399c9e'),(52,'66b9ab'),(28,'b1dbbd'),(19,'ffedc0'),(10,'d4ab6c'),(3,'577457')]:
 add(f'polygon points="{pts}" fill="#c9cf8d" stroke="#{col}" stroke-width="{w}" stroke-linejoin="round"')
def inside(x,y):
 return sum(1 for (a,b),(c,d) in zip(raw,raw[1:]+raw[:1]) if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a)%2
# Inland terraced hills and groves, with fine hatching.
for _ in range(260):
 x,y=r.uniform(-67,67),r.uniform(-58,22)
 if not all(inside(x+5*math.cos(a),y+5*math.sin(a)) for a in range(7)):continue
 u,v=xy(x,y)
 for j,col in enumerate(['a4b975','709c68','427f63','28695c']):
  rad=47-j*11
  add(f'ellipse cx="{u}" cy="{v-j*3}" rx="{rad}" ry="{rad*.68}" fill="#{col}"/>')
  for k in range(10):
   a=r.random()*6.28;xx=u+rad*.9*math.cos(a);yy=v-j*3+rad*.56*math.sin(a)
   line(xx,yy,xx+3,yy-2,'d4d58e')
for _ in range(6800):
 x,y=r.uniform(-68,68),r.uniform(-61,24)
 if not inside(x,y):continue
 u,v=xy(x,y);line(u,v,u+r.uniform(1,7),v-r.uniform(0,3),r.choice(['e4dca0','719960','a5b36b']))
 if r.random()<.13:
  dot(u+2,v+2,4,'648754');dot(u,v,4,'246354');dot(u-1,v-2,2,'77994e')
for route in [[(-56,-43),(-43,-38),(-32,-31),(-18,-25),(-10,-8),(-6,1),(0,12)], [(-22,4),(-6,1),(10,-5),(24,7),(34,10),(45,-3),(59,-14)], [(-10,-8),(-7,-26)], [(24,7),(24,20)]]:
 for a,b in zip(route,route[1:]):
  line(*xy(*a),*xy(*b),'af9559',8);line(*xy(*a),*xy(*b),'ffe4a0',5)
for x,y,n in sorted(cells,key=lambda p:p[1]):
 x+=r.uniform(-2,2);y+=r.uniform(-2,2);w=4+n*.56;h=3+n*.39
 rect(x-w/2+2,y-h/2+2,w,h,'667a53');rect(x-w/2,y-h/2,w,h,'fff0c1')
 rect(x-w/2-.5,y-h/2,w+1,h*.58,r.choice(['ba5135','a84329','d96b3a','656b62']))
 line(x-w/2,y-h/2,x+w/2,y-h/2,'f4ad62',1)
 rect(x-1,y+h*.16,2,h*.34,'294e4b')
s.append('</svg>');(P/'atlas.svg').write_text('\n'.join(s))
