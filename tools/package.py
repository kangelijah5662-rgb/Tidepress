"""Create verified archives. Never ship a stale native copy or local caches."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
import subprocess,tempfile,os
root=Path(__file__).resolve().parents[1]
release=root/'release';out=root/'交付包';out.mkdir(exist_ok=True)
assert (release/'潮刻.html').read_bytes()==(release/'潮刻.app/Contents/Resources/潮刻.html').read_bytes()
def files(base):
    return sorted(p for p in base.rglob('*') if p.is_file() and not any(x in p.parts for x in ('.DS_Store','.git','.godot','__pycache__','交付包','node_modules')))
def write(name,items):
    target=out/(name+'.zip')
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        z=Path(tmp)/'build.zip'
        with ZipFile(z,'w',compression=ZIP_DEFLATED,compresslevel=6) as a:
            for path,relative in items:
                assert not path.is_symlink(),path
                a.write(path,str(relative))
        with ZipFile(z) as a:assert a.testzip() is None
        if name=='潮刻-完整项目':
            subprocess.run(['ditto','-x','-k',str(z),tmp],check=True)
            restored=Path(tmp)/'Tidepress'
            for app in (restored/'release').rglob('*.app'):
                subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
            assert (restored/'先打开我.html').is_file()
            for p,relative in items:
                assert sha256(p.read_bytes()).digest()==sha256((Path(tmp)/relative).read_bytes()).digest(),relative
        os.replace(z,target)
    print(target.name,target.stat().st_size,flush=True)
write('潮刻-完整项目',[(p,Path('Tidepress')/p.relative_to(root)) for p in files(root)])
win=release/'漫游/Windows'
write('潮刻-Windows漫游与工坊',[(p,Path('Tidepress')/p.name) for p in [*files(win),release/'潮刻.html',release/'走到灯亮.html',release/'漫游/五站足迹.json',release/'风车转过北岸-漫游分轨.zip']])
(out/'SHA256.txt').write_text(''.join(sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(out.glob('*.zip'))))
