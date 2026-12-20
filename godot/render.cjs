// Rebuild stems from a clean browser context. No network required.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../release/潮刻.html')).href);
  const s=await page.evaluate(()=>Tide.current());
  if(s.title!=='小岞，潮生')throw Error('Unexpected opening score');
  fs.writeFileSync(path.join(__dirname,'score.json'),JSON.stringify(s,null,2));
  for(const [i,name] of ['qin','dizi','strings','drums'].entries()){
   const b64=await page.evaluate(async i=>{
    const s=Tide.current();s.tracks.forEach((t,j)=>t.mute=i!==j);
    const r=new FileReader(),done=new Promise((ok,fail)=>{r.onload=()=>ok(r.result.split(',')[1]);r.onerror=fail});
    r.readAsDataURL(await Sound.wav(s));return done;
   },i);
   fs.writeFileSync(path.join(__dirname,'tide',name+'.wav'),Buffer.from(b64,'base64'));
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
