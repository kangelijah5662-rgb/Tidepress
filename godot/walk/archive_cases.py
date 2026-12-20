"""Generate negative fixtures in a new temporary directory, never beside the source."""
import pathlib,sys,tempfile,zipfile,json
src=pathlib.Path(sys.argv[1])
out=pathlib.Path(tempfile.mkdtemp(prefix='tide-archives-'))
with zipfile.ZipFile(src) as z: files={n:z.read(n) for n in z.namelist()}
def write(name,entries,method=zipfile.ZIP_STORED):
 with zipfile.ZipFile(out/(name+'.zip'),'w',compression=method) as z:
  for k,v in entries.items():z.writestr(k,v)
write('missing',{k:v for k,v in files.items() if k!='strings.wav'})
write('path',{**{k:v for k,v in files.items() if k!='score.mid'},'../escape':b''})
write('compressed',files,zipfile.ZIP_DEFLATED)
write('invalid-json',{**files,'score.json':b'{'})
write('bad-rate',{**files,'qin.wav':files['qin.wav'][:24]+bytes(4)+files['qin.wav'][28:]})
write('short',{**files,'drums.wav':files['drums.wav'][:-4]})
a=bytearray(src.read_bytes());a[200]^=1
(out/'crc.zip').write_bytes(a)
(out/'truncated.zip').write_bytes(a[:-13])
with (out/'large.zip').open('wb') as f:f.truncate(34*1024*1024)
print(out)
