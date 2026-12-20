// Local monophonic transcription. Decode at 12 kHz, take five YIN-style
// periodicity estimates per cell and use a confidence-weighted median.
window.Hum = (() => {
  const SR = 12000,
    N = 384,
    MAX = 175,
    clamp = (x) => Math.min(1, Math.max(0, x));
  function pitch(d, center) {
    const start = Math.max(
      0,
      Math.min(d.length - N - MAX - 1, Math.round(center) - 280),
    );
    let energy = 0,
      mean = 0;
    for (let i = 0; i < N; i++) {
      const x = d[start + i];
      energy += x * x;
      mean += x;
    }
    const rms = Math.sqrt(Math.max(0, energy / N - (mean / N) ** 2));
    if (rms < 0.0005) return null;
    const diff = new Float64Array(MAX + 1);
    let sum = 0;
    for (let lag = 1; lag <= MAX; lag++) {
      let v = 0;
      for (let i = start; i < start + N; i++) {
        const a = d[i] - d[i + lag];
        v += a * a;
      }
      sum += v;
      diff[lag] = sum ? (v * lag) / sum : 1;
    }
    let j = 12;
    while (j < MAX - 1 && diff[j] > 0.16) j++;
    if (j >= MAX - 1) {
      j = 12;
      for (let k = 13; k < MAX; k++) if (diff[k] < diff[j]) j = k;
    }
    while (j < MAX - 1 && diff[j + 1] < diff[j]) j++;
    if (diff[j] > 0.32) return null;
    const a = diff[j - 1],
      b = diff[j],
      c = diff[j + 1],
      offset = (a - c) / (2 * (a + c - 2 * b) || 1);
    const hz = SR / (j + Math.max(-0.5, Math.min(0.5, offset)));
    return {
      midi: 69 + 12 * Math.log2(hz / 440),
      rms,
      weight: rms * (1 - b) ** 2,
    };
  }
  function estimate(data, start, end) {
    const groups = Array.from({ length: 32 }, (_, i) =>
      [0.14, 0.32, 0.5, 0.68, 0.86]
        .map((f) => pitch(data, SR * (start + ((end - start) * (i + f)) / 32)))
        .filter(Boolean),
    );
    const levels = groups
        .flat()
        .map((n) => n.rms)
        .sort((a, b) => a - b),
      floor = (levels[Math.floor(levels.length * 0.9)] || 0) * 0.045;
    return groups.map((group) => {
      const notes = group
        .filter((n) => n.rms >= floor)
        .sort((a, b) => a.midi - b.midi);
      if (notes.length < 2) return null;
      let half = notes.reduce((a, n) => a + n.weight, 0) / 2;
      for (const n of notes) {
        half -= n.weight;
        if (half <= 0) return n.midi;
      }
      return null;
    });
  }
  function map(s, t, notes) {
    const probe = structuredClone(s),
      choices = [],
      seen = new Set();
    for (let i = 1; i <= 256; i++) {
      probe.tracks[t].values[0] = i / 256;
      const midi = Score.pitch(probe, t, 0);
      if (!seen.has(midi)) {
        seen.add(midi);
        choices.push({ midi, lo: i, hi: i });
      } else choices.at(-1).hi = i;
    }
    const active = notes.filter(Number.isFinite).sort((a, b) => a - b);
    if (!active.length) return Array(32).fill(0);
    const median = active[Math.floor(active.length / 2)],
      middle = (choices[0].midi + choices.at(-1).midi) / 2;
    const shift = 12 * Math.round((middle - median) / 12);
    return notes.map((n) => {
      if (n === null) return 0;
      const best = choices.reduce((a, b) =>
        Math.abs(b.midi - n - shift) < Math.abs(a.midi - n - shift) ? b : a,
      );
      return (best.lo + best.hi) / 512;
    });
  }
  function open(state, selected, apply) {
    const d = document.createElement("dialog");
    d.className = "humDialog";
    d.innerHTML =
      '<div class="row"><h2>把哼唱画进海里</h2><button id="humClose">关闭</button></div><p>选一段独唱、口哨或单音乐器录音。尽量清唱，避开伴奏。只在本机分析，原录音不会写入曲谱。</p><input type="file" id="humFile" accept="audio/*,.wav,.m4a,.mp3"><p id="humStatus" role="status"></p><section hidden><audio controls></audio><canvas width="896" height="256" aria-label="录音波形和识别出的旋律"></canvas><label>起点 <output id="fromV"></output><input id="from" type="range" step=".01" min="0"></label><label>终点 <output id="toV"></output><input id="to" type="range" step=".01" min="0"></label><label>写入声部<select id="humTarget"><option value="0">古琴</option><option value="1">竹笛</option><option value="2">低弦</option></select></label><p>选区均分为 32 拍，旋律移到乐器音域并贴近当前调式。无声处留白，装饰音与速度沿用工坊设置。可在精修里调整。</p><div class="row"><button id="humHear">试听改编</button><button class="dark" id="humApply">写入工坊</button></div></section>';
    document.body.append(d);
    const $ = (id) => d.querySelector("#" + id),
      audio = d.querySelector("audio"),
      section = d.querySelector("section"),
      c = d.querySelector("canvas"),
      g = c.getContext("2d"),
      status = (t) => ($("humStatus").textContent = t);
    let data,
      url,
      playing = false,
      next,
      version = 0,
      raf,
      ready = false;
    $("humTarget").value = Math.min(2, selected);
    function stop() {
      if (playing) Sound.stop();
      playing = false;
      $("humHear").textContent = "试听改编";
    }
    function cleanup() {
      stop();
      audio.pause();
      if (url) URL.revokeObjectURL(url);
      url = null;
      cancelAnimationFrame(raf);
    }
    function update() {
      stop();
      const a = +$("from").value,
        b = +$("to").value,
        t = +$("humTarget").value;
      $("fromV").textContent = a.toFixed(2) + " 秒";
      $("toV").textContent = b.toFixed(2) + " 秒";
      const notes = estimate(data, a, b),
        values = map(state, t, notes),
        count = values.filter(Boolean).length;
      next = structuredClone(state);
      next.tracks[t].values = values;
      next.tracks[t].mute = false;
      if (!next.tracks[t].volume) next.tracks[t].volume = 0.7;
      ready = count > 0;
      $("humApply").disabled = $("humHear").disabled = !ready;
      status(
        ready
          ? "识别到 " + count + " / 32 拍。可拖动起止位置避开前后空白。"
          : "没有稳定音高，请换一段更清晰的单声部录音。",
      );
      g.fillStyle = "#eee8d6";
      g.fillRect(0, 0, c.width, c.height);
      const duration = data.length / SR;
      g.fillStyle = "#cbdcc9";
      g.fillRect(
        (a / duration) * c.width,
        0,
        ((b - a) / duration) * c.width,
        124,
      );
      for (let x = 0; x < c.width; x++) {
        let peak = 0;
        for (
          let j = Math.floor((x * data.length) / c.width);
          j < ((x + 1) * data.length) / c.width;
          j += 3
        )
          peak = Math.max(peak, Math.abs(data[j] || 0));
        const h = 53 * Math.sqrt(peak);
        g.fillStyle = "#295859";
        g.fillRect(x, 62 - h, 1, 2 * h + 1);
      }
      values.forEach((v, i) => {
        g.fillStyle = v ? "#b44329" : "#adad9a";
        g.fillRect(i * 28 + 2, 238 - v * 100, 24, v ? 7 : 2);
      });
    }
    $("humFile").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const token = ++version;
      cleanup();
      section.hidden = true;
      ready = false;
      status("正在读取录音…");
      try {
        if (file.size > 24000000) throw Error("请使用 24 MB 以内的短录音");
        const probe = document.createElement("audio"),
          probeURL = URL.createObjectURL(file);
        try {
          const duration = await new Promise((resolve, reject) => {
            probe.onloadedmetadata = () => resolve(probe.duration);
            probe.onerror = () =>
              reject(Error("请换用浏览器可播放的 WAV、M4A 或 MP3"));
            probe.preload = "metadata";
            probe.src = probeURL;
          });
          if (!Number.isFinite(duration) || duration < 1 || duration > 120)
            throw Error("请截取 1 至 120 秒的录音");
        } finally {
          probe.removeAttribute("src");
          probe.load();
          URL.revokeObjectURL(probeURL);
        }
        if (token !== version || !d.open) return;
        const ctx = new OfflineAudioContext(1, 1, SR),
          buf = await ctx.decodeAudioData(await file.arrayBuffer());
        if (token !== version || !d.open) return;
        if (buf.duration < 1 || buf.duration > 120)
          throw Error("请截取 1 至 120 秒的录音");
        data = buf.getChannelData(0);
        let energy = 0;
        for (let ch = 0; ch < buf.numberOfChannels; ch++) {
          const channel = buf.getChannelData(ch);
          let e = 0;
          for (let i = 0; i < channel.length; i += 11)
            e += channel[i] * channel[i];
          if (e > energy) {
            energy = e;
            data = channel;
          }
        }
        url = URL.createObjectURL(file);
        audio.src = url;
        $("from").max = $("to").max = buf.duration;
        $("from").value = 0;
        $("to").value = buf.duration;
        section.hidden = false;
        update();
      } catch (e) {
        if (token === version) status("读取失败。" + e.message);
      }
    };
    for (const id of ["from", "to", "humTarget"])
      $(id).oninput = () => {
        const duration = data.length / SR;
        if (+$("to").value - +$("from").value < 1) {
          if (id === "from") $("from").value = Math.max(0, +$("to").value - 1);
          else $("to").value = Math.min(duration, +$("from").value + 1);
        }
        cancelAnimationFrame(raf);
        ready = false;
        raf = requestAnimationFrame(update);
      };
    audio.onplay = () => {
      stop();
      if (
        audio.currentTime < +$("from").value ||
        audio.currentTime >= +$("to").value
      )
        audio.currentTime = +$("from").value;
    };
    audio.ontimeupdate = () => {
      if (!audio.paused && audio.currentTime >= +$("to").value) audio.pause();
    };
    $("humHear").onclick = async () => {
      if (playing) return stop();
      if (!ready) return;
      audio.pause();
      playing = true;
      $("humHear").textContent = "停止试听";
      try {
        await Sound.start(next);
      } catch (e) {
        stop();
        status(e.message);
      }
    };
    $("humClose").onclick = () => d.close();
    $("humApply").onclick = () => {
      if (ready) {
        stop();
        apply(next, +$("humTarget").value);
        d.close();
      }
    };
    d.onclose = () => {
      version++;
      cleanup();
      d.remove();
    };
    d.showModal();
  }
  return { open, estimate, map };
})();
