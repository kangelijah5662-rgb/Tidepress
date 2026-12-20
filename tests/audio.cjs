// Run with Node and Playwright (or PLAYWRIGHT_PATH pointing to playwright-core).
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const file of ['score.js','audio.js'])await page.addScriptTag({path:path.join(__dirname,'..',file)});
  console.log(await page.evaluate(async()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const wait=t=>new Promise(r=>setTimeout(r,t)),stats=[];
    const s=Score.make('山海之间');
    await Sound.start(s,31.9);await wait(340);check(Sound.beat()>32,'wrap');
    const before=Sound.beat();Sound.update({...s,bpm:145});await wait(260);
    check(Sound.beat()>before+.4,'tempo');Sound.stop();const b=Sound.beat();
    await wait(100);check(Sound.beat()===b,'stop');
    await Sound.preview(0,65);Sound.stop();
    for(let i=0;i<=4;i++){
      const song=Score.make('山海之间',i%3);
      song.tracks.forEach((t,j)=>t.mute=i===4||(i>0&&j!==i));
      const start=performance.now(),wav=await Sound.wav(song,2),buf=await wav.arrayBuffer();
      const n=Math.round(32*60/song.bpm*44100),pcm=new Int16Array(buf,44);
      check(pcm.length===4*n,'WAV length');
      let peak=0,sum=0,side=0;
      for(let k=0;k<n*2;k++){
        const v=pcm[k]/32768;peak=Math.max(peak,Math.abs(v));sum+=v*v;
        if(!(k%2))side+=Math.abs(pcm[k]-pcm[k+1]);
        check(pcm[k]===pcm[k+2*n],'repeated PCM');
      }
      const rms=Math.sqrt(sum/(2*n)),seam=Math.abs(pcm[0]-pcm[2*n-2])/32768;
      check(i===4?peak===0:rms>.003&&peak<.95&&side>0,'levels '+i+' '+rms);
      check(seam<.17,'wrap discontinuity');
      const m=new DataView(await Sound.midi(song,2).arrayBuffer());
      check(m.getUint32(0)===0x4d546864&&m.getUint16(10)===5,'MIDI header');
      let p=14;for(let j=0;j<5;j++){check(m.getUint32(p)===0x4d54726b,'track');p+=8+m.getUint32(p+4);check(m.getUint16(p-2)===0x2f00,'EOT');}
      check(p===m.byteLength,'MIDI length');
      stats.push({i,peak,rms,seam,ms:Math.round(performance.now()-start)});
    }
    return stats;
  }));
  if(errors.length)throw Error(errors.join('\n'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
