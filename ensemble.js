// A one-player reduction of the actual notes. The sound clock owns the timeline;
// animation frames only display it. The four pickup beats use the preceding lap.
window.Ensemble = (() => {
  "use strict";
  const tracks = ["古琴", "竹笛", "低弦", "潮鼓"],
    keys = ["D", "F", "J", "K"];
  const colors = ["#ffe6a0", "#93efdf", "#ffc4a5", "#dae0ff"];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pad = (x) => String(x).padStart(2, "0");
  const WINDOW = 155;
  let dlg,
    source,
    mix,
    chart = [],
    mode = "ready",
    token = 0,
    raf = 0,
    scene = null;
  let score,
    chain,
    bestChain,
    counts,
    strays,
    offset,
    ms,
    recordKey,
    best,
    next,
    opened,
    closed,
    count,
    lastCue;
  let flashes = [],
    bursts = [],
    lastDraw = -10,
    lagSum,
    hits;
  const $ = (id) => dlg.querySelector("#eg-" + id);
  const lanes = () => Array.from($("pads").children);
  function reduce(s, level) {
    // Group ornaments with their principal attack. Underrepresented instruments
    // get the next available slot, while rare flute and bass entries stay audible.
    const events = Score.events(s).filter(
      (e) =>
        !s.tracks[e.track].mute &&
        s.tracks[e.track].volume > 0 &&
        e.beat < 31.8,
    );
    const gap = [0.9, 0.44, 0.22][level],
      targets = [],
      used = [0, 0, 0, 0],
      last = [-8, -8, -8, -8];
    const minGap = Math.max(gap, (0.32 * s.bpm) / 60);
    for (let i = 0; i < events.length;) {
      const first = events[i].beat;
      let pick = null,
        weight = -Infinity;
      while (
        i < events.length &&
        events[i].beat < first + Math.min(0.14, minGap / 2)
      ) {
        const e = events[i++],
          j = e.track;
        const w =
          e.velocity +
          0.11 * Math.min(8, first - last[j]) -
          0.018 * used[j] +
          [0.18, 0.12, 0.04, 0][j];
        if (w > weight) {
          pick = e;
          weight = w;
        }
      }
      targets.push({
        beat: pick.beat,
        lane: pick.track,
        midi: pick.midi,
        done: false,
      });
      last[pick.track] = pick.beat;
      used[pick.track]++;
      while (i < events.length && events[i].beat < pick.beat + minGap - 1e-7)
        i++;
    }
    return targets;
  }
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++)
      h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  function readBest() {
    try {
      return clamp(Number(localStorage.getItem(recordKey)) || 0, 0, 10000);
    } catch {
      return 0;
    }
  }
  function points() {
    return Math.max(
      0,
      Math.round(((score - strays * 15) * 100) / Math.max(1, chart.length)),
    );
  }
  function stats() {
    $("points").textContent = String(points()).padStart(5, "0");
    $("chain").textContent = chain;
    $("hits").textContent = hits + " / " + chart.length;
    $("best").textContent = best || "—";
  }
  function renderResult() {
    const mean = hits ? Math.round(lagSum / hits) : 0;
    $("result").textContent =
      "正拍 " +
      counts[0] +
      "　贴近 " +
      counts[1] +
      "　擦边 " +
      counts[2] +
      "　漏拍 " +
      counts[3] +
      "　多按 " +
      strays +
      "　最高连击 " +
      bestChain +
      (hits
        ? "　平均" +
          (mean === 0
            ? "正中"
            : (mean > 0 ? "晚" : "早") + Math.abs(mean) + " 毫秒")
        : "");
  }
  function message(s) {
    $("status").textContent = s;
  }
  function setMode(m) {
    mode = m;
    dlg.dataset.phase = m;
    const busy = m === "running" || m === "starting";
    $("settings").disabled = busy;
    $("start").disabled = !chart.length || m === "starting";
    $("start").textContent =
      m === "starting"
        ? "准备中…"
        : m === "running"
          ? "重新开始"
          : m === "result"
            ? "再来一遍"
            : "开始合奏";
    $("reset").hidden = !busy;
    $("result").hidden = m !== "result";
    lanes().forEach((b) => (b.disabled = m !== "running"));
  }
  function prepare() {
    mix = structuredClone(source);
    mix.bpm = Math.round((source.bpm * Number($("speed").value)) / 100);
    ms = 60000 / mix.bpm;
    offset = Number($("offset").value);
    $("offsetValue").textContent = (offset > 0 ? "+" : "") + offset + " ms";
    chart = reduce(mix, +$("level").value);
    recordKey =
      "tidepress.ensemble.1." + hash(JSON.stringify([mix, +$("level").value]));
    best = readBest();
    score = chain = bestChain = strays = next = lagSum = hits = 0;
    counts = [0, 0, 0, 0];
    flashes = [-10, -10, -10, -10];
    bursts = [];
    opened = closed = false;
    count = -1;
    lastCue = null;
    $("tempo").textContent = mix.bpm + " BPM · 32 拍";
    $("bar").value = 0;
    $("cue").textContent = "预备";
    $("judge").textContent = chart.length ? "看准白线" : "暂无音符";
    $("detail").textContent = chart.length
      ? "先数四拍"
      : "请返回工坊开启有音符的声部";
    message(chart.length ? "" : "当前曲谱没有可听的起音。");
    stats();
    setMode("ready");
    draw(-0.72);
  }
  function stop() {
    token++;
    cancelAnimationFrame(raf);
    Sound.stop();
  }
  function reset() {
    stop();
    prepare();
  }
  function exit() {
    stop();
    mode = "closed";
    dlg.close();
  }
  function fail(e) {
    reset();
    message(e?.message || "声音未能启动，请再试一次。");
  }
  function finish() {
    stop();
    if (points() > best) {
      best = points();
      try {
        localStorage.setItem(recordKey, String(best));
        message("刷新了这首曲子在当前速度和难度下的本机纪录。");
      } catch {
        message("本次成绩已显示，浏览器未能保存纪录。");
      }
    } else message("");
    $("cue").textContent = "终曲";
    $("bar").value = 32;
    $("judge").textContent =
      hits === chart.length && !strays ? "全曲连击" : "合奏结束";
    $("detail").textContent = points() + " 分";
    stats();
    renderResult();
    setMode("result");
    draw(33);
  }
  async function start() {
    stop();
    prepare();
    if (!chart.length) return;
    const id = token;
    setMode("starting");
    // Let the previous lap warm the synth silently. Restoring the mix slightly
    // before the downbeat keeps onset scheduling on the Web Audio clock.
    const silent = structuredClone(mix);
    silent.tracks.forEach((t) => (t.mute = true));
    try {
      await Sound.start(silent, 28);
      if (id !== token) return;
      setMode("running");
      $("pads").children[0].focus({ preventScroll: true });
      $("stage").scrollIntoView({ block: "nearest" });
      frame();
    } catch (e) {
      if (id === token) fail(e);
    }
  }
  function judge(word, detail) {
    $("judge").textContent = word;
    $("detail").textContent = detail;
  }
  function expire(beat) {
    while (next < chart.length) {
      const n = chart[next];
      if (n.done) {
        next++;
        continue;
      }
      if ((beat - n.beat) * ms <= WINDOW) break;
      n.done = true;
      counts[3]++;
      chain = 0;
      next++;
      judge("漏拍", tracks[n.lane] + " · " + keys[n.lane]);
      stats();
    }
  }
  function hit(lane, e) {
    if (mode !== "running") return;
    // Compensate bounded main-thread dispatch delay, never a wall-clock epoch.
    const delay = clamp(performance.now() - e.timeStamp, 0, 80);
    const beat = Sound.beat() - 32 - (offset + delay) / ms;
    flashes[lane] = performance.now();
    if (beat < -WINDOW / ms) return;
    expire(beat);
    const n = chart[next],
      delta = n ? (beat - n.beat) * ms : Infinity;
    if (!n || n.lane !== lane || Math.abs(delta) > WINDOW) {
      if (n) {
        chain = 0;
        strays++;
        judge("多按", tracks[lane] + " · " + keys[lane]);
        stats();
      }
      return;
    }
    const grade = Math.abs(delta) <= 55 ? 0 : Math.abs(delta) <= 100 ? 1 : 2;
    n.done = true;
    next++;
    counts[grade]++;
    chain++;
    hits++;
    lagSum += delta;
    score += [100, 70, 40][grade];
    bestChain = Math.max(bestChain, chain);
    const diff = Math.round(delta);
    judge(
      ["正拍", "贴近", "擦边"][grade],
      tracks[lane] +
        " · " +
        (diff === 0
          ? "正中"
          : (diff < 0 ? "早 " : "晚 ") + Math.abs(diff) + " ms"),
    );
    bursts.push({ lane, time: performance.now() });
    stats();
    // A quiet, short rim confirms successful input without masking the score.
    if ($("click").checked) Sound.preview(3, 37, 0.22).catch(() => {});
  }
  function frame() {
    if (mode !== "running") return;
    const raw = Sound.beat() - 32,
      beat = raw - offset / ms;
    if (!opened && raw >= -0.16) {
      Sound.update(mix);
      opened = true;
    }
    if (!closed && raw >= 31.82) {
      const empty = structuredClone(mix);
      empty.tracks.forEach((t) => t.values.fill(0));
      Sound.update(empty);
      closed = true;
    }
    if (raw < 0) {
      const k = 4 + Math.floor(raw);
      if (k !== count) {
        count = k;
        Sound.preview(3, k === 0 ? 45 : 37, 0.58).catch(() => {});
      }
    }
    const cue = Math.floor(beat);
    if (cue !== lastCue) {
      lastCue = cue;
      $("cue").textContent =
        cue < 0
          ? "倒数 " + Math.min(4, -cue)
          : pad(Math.min(32, cue + 1)) + " / 32";
      if (cue >= 0 && !hits && !strays && !counts[3])
        judge("跟上拍子", "按下对应声部");
    }
    // Leave a small grace interval for input events queued behind a frame.
    expire(beat - 80 / ms);
    if (raw >= 32 && beat >= 32 + 0.04) {
      expire(34);
      finish();
      return;
    }
    $("bar").value = Math.max(0, beat);
    draw(beat);
    raf = requestAnimationFrame(frame);
  }
  function shape(g, x, y, r, lane, fill) {
    g.beginPath();
    if (lane === 0) g.arc(x, y, r, 0, Math.PI * 2);
    else {
      const n = [0, 4, 3, 6][lane];
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        g.lineTo(x + Math.cos(a) * r * 1.11, y + Math.sin(a) * r * 1.11);
      }
      g.closePath();
    }
    g.fillStyle = fill;
    g.fill();
  }
  function draw(beat) {
    const c = $("canvas"),
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    const d = Math.min(2, devicePixelRatio || 1),
      pw = Math.round(w * d),
      ph = Math.round(h * d);
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
      scene = null;
    }
    const g = c.getContext("2d");
    g.setTransform(d, 0, 0, d, 0, 0);
    if (!scene) {
      // Cache the score's own woodblock print as the playing surface.
      scene = document.createElement("canvas");
      scene.width = pw;
      scene.height = ph;
      const a = document.createElement("canvas");
      a.width = Math.max(pw, Math.round(ph * 1.8));
      a.height = ph;
      Art.draw(a, source, -1, -1);
      const bg = scene.getContext("2d");
      bg.drawImage(a, Math.round((pw - a.width) * 0.92), 0);
      const wash = bg.createLinearGradient(0, 0, 0, ph);
      wash.addColorStop(0, "rgba(14,42,45,.46)");
      wash.addColorStop(0.52, "rgba(8,40,43,.70)");
      wash.addColorStop(1, "rgba(6,31,38,.83)");
      bg.fillStyle = wash;
      bg.fillRect(0, 0, pw, ph);
    }
    g.drawImage(scene, 0, 0, w, h);
    const now = performance.now(),
      width = w / 4,
      line = h - 30,
      r = Math.min(17, width * 0.16);
    const speed = (line - 8) / clamp(2300 / ms, 2.1, 5);
    const y = (b) => line - (b - beat) * speed;
    for (let j = 0; j < 4; j++) {
      const x = width * (j + 0.5),
        hot = now - flashes[j] < 115;
      if (hot) {
        g.fillStyle = "#fff4ce44";
        g.fillRect(x - width / 2, 0, width, h);
      }
      if (j) {
        g.fillStyle = "#fff7d737";
        g.fillRect(j * width, 0, 1, h);
      }
      shape(g, x, line, r + 4, j, "#fff9dc");
      shape(g, x, line, r + 1, j, hot ? colors[j] : "#12383b");
    }
    for (let k = Math.ceil(beat); k <= 32 && y(k) >= 0; k++) {
      g.fillStyle = k % 4 === 0 ? "#fff6d34d" : "#fff6d31d";
      g.fillRect(0, y(k), w, 1);
    }
    g.fillStyle = "#fff9dc";
    for (let j = 0; j <= 4; j++) {
      const left = j === 0 ? 0 : (j - 0.5) * width + r + 6,
        right = j === 4 ? w : (j + 0.5) * width - r - 6;
      g.fillRect(left, line - 1, right - left, 2);
    }
    for (const n of chart) {
      if (n.done || y(n.beat) < -24 || y(n.beat) > h + 24) continue;
      const x = (n.lane + 0.5) * width,
        b = y(n.beat);
      shape(g, x, b, r + 2, n.lane, "#09292f");
      shape(g, x, b, r, n.lane, colors[n.lane]);
      shape(g, x, b, r * 0.31, n.lane, "#153b3b");
    }
    bursts = bursts.filter((p) => now - p.time < 320);
    for (const p of bursts) {
      const f = (now - p.time) / 320,
        x = (p.lane + 0.5) * width;
      g.globalAlpha = 1 - f;
      g.strokeStyle = colors[p.lane];
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, line, r + 5 + 26 * f, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    lastDraw = beat;
  }
  function create() {
    dlg = document.createElement("dialog");
    dlg.id = "ensemble-game";
    dlg.setAttribute("aria-labelledby", "eg-title");
    dlg.innerHTML =
      '<div class="eg-row"><div><small>潮 刻　 /　 E N S E M B L E</small><h2 id="eg-title">海上合奏</h2></div><button id="eg-exit">退出</button></div><div class="eg-row eg-caption"><b id="eg-name"></b><span id="eg-tempo"></span></div><div id="eg-stage"><div class="eg-stats"><div>得分<b id="eg-points"></b></div><div>连击<b id="eg-chain"></b></div><div>命中<b id="eg-hits"></b></div><div>本机最佳<b id="eg-best"></b></div></div><div id="eg-field"><canvas id="eg-canvas" aria-label="音符从上方落向白线。四列从左到右是琴、笛、弦、鼓。"></canvas><div id="eg-feedback"><b id="eg-judge"></b><span id="eg-detail"></span></div><span id="eg-cue"></span></div><div id="eg-pads">' +
      tracks
        .map(
          (name, i) =>
            '<button data-lane="' +
            i +
            '" aria-keyshortcuts="' +
            keys[i] +
            '"><kbd>' +
            keys[i] +
            "</kbd>" +
            name +
            "</button>",
        )
        .join("") +
      '</div><progress id="eg-bar" max="32" value="0" aria-label="本轮进度"></progress></div><p id="eg-result" role="status"></p><div class="eg-row eg-controls"><button id="eg-start">开始合奏</button><button id="eg-reset">停下调整</button><label><input id="eg-click" type="checkbox" checked> 命中回声</label></div><fieldset id="eg-settings"><label>练习速度<select id="eg-speed"><option value="65">慢练 · 65%</option><option value="80">放慢 · 80%</option><option value="100" selected>原速 · 100%</option></select></label><label>音符密度<select id="eg-level"><option value="0">疏朗</option><option value="1" selected>合奏</option><option value="2">紧凑</option></select></label><label>延迟补偿 <output id="eg-offsetValue"></output><input type="range" id="eg-offset" min="-180" max="240" step="10" value="0"></label></fieldset><p id="eg-status" role="status"></p><p>倒数四拍后，音符中心落到白线时按对应的键。手机可点对应列或下方声部。伴奏完整播放，只需跟上标出的音。若总是偏晚，可增加延迟补偿。</p>';
    document.body.append(dlg);
    $("field").prepend($("feedback"), $("cue"));
    $("exit").onclick = exit;
    $("start").onclick = start;
    $("reset").onclick = reset;
    $("settings").oninput = prepare;
    dlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      exit();
    });
    dlg.addEventListener("close", () => {
      if (!dlg.open && (mode === "running" || mode === "starting")) stop();
    });
    dlg.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const j = keys.indexOf(e.code.replace(/^Key/, ""));
      if (j < 0) return;
      e.preventDefault();
      if (!e.repeat) hit(j, e);
    });
    $("canvas").addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const r = e.currentTarget.getBoundingClientRect();
      hit(clamp(Math.floor(((e.clientX - r.left) * 4) / r.width), 0, 3), e);
    });
    $("pads").addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-lane]");
      if (!b || e.button !== 0) return;
      e.preventDefault();
      hit(+b.dataset.lane, e);
    });
    $("pads").addEventListener("click", (e) => {
      const b = e.target.closest("[data-lane]");
      if (b && e.detail === 0) hit(+b.dataset.lane, e);
    });
    new ResizeObserver(() => {
      if (dlg.open && mode !== "running") draw(lastDraw);
    }).observe($("canvas"));
    document.addEventListener("visibilitychange", () => {
      if (
        document.hidden &&
        dlg.open &&
        (mode === "running" || mode === "starting")
      ) {
        reset();
        message("切换窗口后已停止。准备好时可以重新开始。");
      }
    });
  }
  function open(state) {
    if (!dlg) create();
    if (dlg.open) return;
    source = structuredClone(state);
    scene = null;
    $("name").textContent = source.title;
    dlg.showModal();
    dlg.scrollTop = 0;
    reset();
  }
  return { open };
})();
