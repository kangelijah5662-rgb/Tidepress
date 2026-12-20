"""Decode every release movie. Measure audio alignment against the source WAV."""
from pathlib import Path
import subprocess,json,numpy as np
root=Path(__file__).resolve().parents[1];out=root/'release'
def pcm(p):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(p),'-t','10','-ac','1','-ar','44100','-f','f32le','-']),dtype='<f4')
for p in sorted([*out.glob('*.mp4'),*out.glob('*.m4a')]):
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(p),'-f','null','-'],check=True)
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(p)]))['streams']
    durations=[float(s['duration']) for s in streams if s['codec_type'] in ('video','audio')]
    assert max(durations)-min(durations)<.06,(p,durations)
    src=out/(p.stem.split('-')[0]+'.wav')
    if src.exists():
        x,y=pcm(p),pcm(src)
        n=1<<(len(x)+len(y)).bit_length()
        cross=np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(y,n).conj(),n)
        lag=(np.argmax(cross)+n//2)%n-n//2
        corr=max(cross)/np.sqrt(np.dot(x,x)*np.dot(y,y))
        print(p.name,'delay',lag,'frames, correlation',round(corr,5))
        assert abs(lag)<128 and corr>.96
    else:print(p.name,durations)
