"""Install the Godot-rendered icon into the standard 4.6.3 Windows template using LIEF on macOS."""
import pathlib,struct,subprocess,tempfile,sys,lief
exe=pathlib.Path(sys.argv[1]); icon=sys.argv[2]
pe=lief.PE.parse(str(exe))
types={x.id:x for x in pe.resources.childs}
group=types[14].childs[0].childs[0]
header=bytearray(group.content)
with tempfile.TemporaryDirectory() as d:
 for i in range(struct.unpack_from('<H',header,4)[0]):
  offset=6+14*i
  size=header[offset] or 256
  ident=struct.unpack_from('<H',header,offset+12)[0]
  dest=pathlib.Path(d)/f'{size}.png'
  subprocess.run(['sips','-z',str(size),str(size),icon,'--out',str(dest)],check=True)
  data=dest.read_bytes()
  next(x for x in types[3].childs if x.id==ident).childs[0].content=data
  struct.pack_into('<HHI',header,offset+4,1,32,len(data))
 group.content=bytes(header)
 out=exe.with_suffix('.new')
 pe.write(str(out))
 test=lief.PE.parse(str(out))
 assert test.header.machine==pe.header.machine and len(test.imports)==len(pe.imports)
 assert len(test.resources_manager.icons)==6 and all(bytes(i.pixels).startswith(b'\x89PNG') for i in test.resources_manager.icons)
 out.replace(exe)
