// Tap the post-limiter stereo bus. A silent output keeps the worklet clock
// running across pauses without doubling the audible mix.
window.Live = (() => {
  const processor = `
 class Tape extends AudioWorkletProcessor {
   constructor(){super();this.buf=new Int16Array(16384);this.i=0;this.done=false
     this.port.onmessage=()=>{this.flush();this.done=true;this.port.postMessage(null)}
   }
   flush(){if(this.i){const b=this.buf.slice(0,this.i);this.port.postMessage(b,[b.buffer]);this.i=0}}
   process(inputs,outputs){
     if(this.done)return false
     const [l,r=l]=inputs[0],n=outputs[0][0].length
     for(let j=0;j<n;j++){
       this.buf[this.i++]=Math.round(32767*(l?.[j]||0))
       this.buf[this.i++]=Math.round(32767*(r?.[j]||0))
       if(this.i===this.buf.length)this.flush()
     }
     return true
   }
 }
 registerProcessor('tide-tape',Tape)`;
  let installed = false;
  function wav(parts, rate) {
    const size = parts.reduce((n, p) => n + p.byteLength, 0),
      h = new DataView(new ArrayBuffer(44));
    for (const [i, t] of [
      [0, "RIFF"],
      [8, "WAVEfmt "],
      [36, "data"],
    ])
      Array.from(t, (c, j) => h.setUint8(i + j, c.charCodeAt(0)));
    for (const [i, v] of [
      [4, 36 + size],
      [16, 16],
      [24, rate],
      [28, rate * 4],
      [40, size],
    ])
      h.setUint32(i, v, true);
    for (const [i, v] of [
      [20, 1],
      [22, 2],
      [32, 4],
      [34, 16],
    ])
      h.setUint16(i, v, true);
    return new Blob([h.buffer, ...parts], { type: "audio/wav" });
  }
  return async function start(finish) {
    const bus = await Sound.tap(),
      ctx = bus.context;
    if (!ctx.audioWorklet)
      throw Error("此浏览器不支持现场录音，仍可导出循环 WAV");
    if (!installed) {
      await ctx.audioWorklet.addModule(
        "data:text/javascript;charset=utf-8," + encodeURIComponent(processor),
      );
      installed = true;
    }
    const node = new AudioWorkletNode(ctx, "tide-tape", {
        channelCount: 2,
        channelCountMode: "explicit",
      }),
      parts = [];
    let stopped = false,
      frames = 0;
    function stop() {
      if (!stopped) {
        stopped = true;
        node.port.postMessage("stop");
      }
    }
    node.port.onmessage = ({ data }) => {
      if (data) {
        parts.push(data);
        frames += data.length / 2;
        if (frames >= ctx.sampleRate * 600) stop();
        return;
      }
      bus.disconnect(node);
      node.disconnect();
      node.port.close();
      finish(wav(parts, ctx.sampleRate));
    };
    bus.connect(node);
    node.connect(ctx.destination);
    return stop;
  };
})();
