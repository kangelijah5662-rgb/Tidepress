// Step input edits the same 32 contour samples used by the print and score.
window.Keys = (() => {
  "use strict";
  const copy = structuredClone,
    names = ["古琴", "竹笛", "低弦", "潮鼓"];
  const letters = ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "]"];
  const codes = [
    "KeyA",
    "KeyS",
    "KeyD",
    "KeyF",
    "KeyG",
    "KeyH",
    "KeyJ",
    "KeyK",
    "KeyL",
    "Semicolon",
    "Quote",
    "BracketRight",
  ];
  const notes = [
    "C",
    "C♯",
    "D",
    "D♯",
    "E",
    "F",
    "F♯",
    "G",
    "G♯",
    "A",
    "A♯",
    "B",
  ];
  const pitchName = (n) => notes[n % 12] + (Math.floor(n / 12) - 1);
  const drums = { 36: "低鼓", 37: "边击", 42: "沙声", 45: "桶鼓", 49: "镲" };
  const densities = [0.17, 0.36, 0.54, 0.69, 0.8, 0.96];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = (n) => String(n).padStart(2, "0");
  let dlg,
    s,
    t,
    at,
    apply,
    undo,
    redo,
    clip,
    write,
    solo,
    playing,
    raf,
    serial = 0,
    head = -1,
    pads = [];
  const $ = (id) => dlg.querySelector("#ky-" + id);
  const tr = () => s.tracks[t];
  const button = (a, label) =>
    '<button type="button" data-ky="' + a + '">' + label + "</button>";
  const control = (a) => dlg.querySelector('[data-ky="' + a + '"]');
  function message(text) {
    $("status").textContent = text;
  }
  function fail(err) {
    message(err?.message || "暂时无法播放，请再试一次。");
  }
  function snapshot() {
    return { s: copy(s), t, at };
  }
  function remember() {
    undo.push(snapshot());
    if (undo.length > 100) undo.shift();
    redo = [];
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    ({ s, t, at } = from.pop());
    refresh();
    if (!dlg.contains(document.activeElement)) $("roll").children[at].focus();
  }
  function listenState() {
    const mix = copy(s);
    if (solo)
      mix.tracks.forEach((r, i) => {
        r.mute = i !== t;
        if (i === t && !r.volume) r.volume = 0.7;
      });
    return mix;
  }
  function preview(m) {
    Sound.preview(t, m).catch(fail);
  }
  function mark(i) {
    if (head === i) return;
    if (head >= 0) $("roll").children[head].classList.remove("ky-playing");
    head = i;
    if (i >= 0) $("roll").children[i].classList.add("ky-playing");
    $("now").textContent = i < 0 ? "" : "播放 " + pad(i + 1);
  }
  function tick() {
    if (!playing) return;
    mark(Math.floor(Sound.beat()) % 32);
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    serial++;
    playing = false;
    cancelAnimationFrame(raf);
    mark(-1);
    Sound.stop();
    control("play").textContent = "循环试听";
    control("play").setAttribute("aria-pressed", "false");
  }
  async function start() {
    const id = ++serial;
    playing = true;
    control("play").textContent = "停止试听";
    control("play").setAttribute("aria-pressed", "true");
    try {
      await Sound.start(listenState(), at);
      if (id === serial) {
        Sound.update(listenState());
        tick();
      }
    } catch (e) {
      if (id === serial) {
        stop();
        fail(e);
      }
    }
  }
  // Query the public score mapping so a change of mode never leaves stale key labels.
  function buildPads() {
    const probe = copy(s);
    if (t === 3)
      return densities.map((v, i) => {
        probe.tracks[t].values[at] = v;
        const midi = Score.pitch(probe, t, at);
        return { v, midi, label: "密度 " + (i + 1), sub: drums[midi] };
      });
    const count = [12, 8, 7][t];
    return Array.from({ length: count }, (_, i) => {
      const v = i / (count - 1) || 0.012;
      probe.tracks[t].values[at] = v;
      const midi = Score.pitch(probe, t, at);
      return { v, midi, label: pitchName(midi), sub: "" };
    });
  }
  function nearest(v) {
    if (t !== 3) return Math.round(v * (pads.length - 1));
    return densities.reduce(
      (best, x, i) =>
        Math.abs(v - x) < Math.abs(v - densities[best]) ? i : best,
      0,
    );
  }
  function transpose(v, delta) {
    if (!v) return 0;
    const i = nearest(v),
      j = clamp(i + delta, 0, pads.length - 1);
    return i === j ? v : pads[j].v;
  }
  function padPress(i) {
    if (!pads[i]) return;
    preview(pads[i].midi);
    if (write) put(pads[i].v);
    const key = $("pads").children[i];
    key.classList.remove("ky-hit");
    void key.offsetWidth;
    key.classList.add("ky-hit");
  }
  function put(v) {
    remember();
    tr().values[at] = v;
    at = (at + 1) % 32;
    refresh();
  }
  function shiftCursor(i, focus = false) {
    at = (i + 32) % 32;
    paint();
    if (focus) $("roll").children[at].focus();
  }
  function refresh() {
    message("");
    paint();
    if (playing) Sound.update(listenState());
  }
  function paint() {
    pads = buildPads();
    const values = tr().values,
      v = values[at];
    const events = Score.events(s).filter((e) => e.track === t);
    const hits = Array.from({ length: 32 }, () => []);
    for (const e of events)
      hits[Math.floor(e.beat)].push(
        t === 3 ? drums[e.midi] : pitchName(e.midi),
      );
    const label = (i) =>
      !values[i]
        ? "休止"
        : t === 3
          ? "密度 " + (nearest(values[i]) + 1)
          : pitchName(Score.pitch(s, t, i));
    $("mode").textContent = Score.scales[s.scale] + "   ·   " + s.bpm + " BPM";
    $("where").textContent =
      "第 " + (1 + (at >> 2)) + " 小节 · " + pad(at + 1) + " / 32";
    $("note").textContent = label(at);
    $("hit").textContent = hits[at].length
      ? "本拍起音　" + hits[at].join(" · ")
      : v
        ? "本拍没有新起音"
        : "此拍休止";
    $("warn").textContent =
      tr().mute || !tr().volume
        ? "此声部在合奏中无声。按键仍可试音，也可打开独听。"
        : "";
    $("tracks")
      .querySelectorAll("button")
      .forEach((b, i) => {
        b.setAttribute("aria-pressed", t === i);
        b.textContent =
          names[i] + (s.tracks[i].mute || !s.tracks[i].volume ? " · 静" : "");
      });
    Array.from($("roll").children).forEach((b, i) => {
      const value = values[i],
        desc =
          "第 " +
          (i + 1) +
          " 拍，" +
          label(i) +
          "，" +
          (hits[i].length ? "起音 " + hits[i].join("、") : "无新起音");
      b.setAttribute("aria-label", desc);
      b.title = desc;
      b.tabIndex = i === at ? 0 : -1;
      b.setAttribute("aria-pressed", i === at);
      b.classList.toggle("ky-rest", !value);
      b.classList.toggle("ky-hitbeat", !!hits[i].length);
      b.style.setProperty("--height", Math.round(100 * value) + "%");
      b.querySelector("em").textContent = value
        ? t === 3
          ? String(nearest(value) + 1)
          : label(i)
        : "—";
    });
    const board = $("pads");
    if (board.children.length !== pads.length)
      board.innerHTML = pads
        .map(
          (_, i) =>
            '<button type="button" data-pad="' +
            i +
            '"><kbd></kbd><b></b><span></span></button>',
        )
        .join("");
    board.style.setProperty("--count", pads.length);
    Array.from(board.children).forEach((b, i) => {
      const p = pads[i];
      b.querySelector("kbd").textContent = letters[i];
      b.querySelector("b").textContent = p.label;
      b.querySelector("span").textContent = p.sub;
      b.classList.toggle("ky-pitch", !!v && nearest(v) === i);
      b.setAttribute(
        "aria-label",
        p.label + " " + p.sub + "，按键 " + letters[i],
      );
      b.setAttribute("aria-keyshortcuts", letters[i].trim());
    });
    control("write").setAttribute("aria-pressed", write);
    control("write").textContent = write ? "逐拍录入 · 开" : "逐拍录入 · 关";
    control("solo").setAttribute("aria-pressed", solo);
    control("solo").textContent = solo ? "独听 · 开" : "独听 · 关";
    control("undo").disabled = !undo.length;
    control("redo").disabled = !redo.length;
    control("paste").disabled = !clip || clip.t !== t;
    control("up").textContent = t === 3 ? "加密一级" : "升一级";
    control("down").textContent = t === 3 ? "减密一级" : "降一级";
    $("hint").textContent =
      (write ? "按键写入并前进一拍。" : "按键只试音。") +
      (t === 3 ? "鼓键控制疏密，鼓种随拍位变化。" : "键盘从低到高排列。") +
      " 实心点表示本拍有新起音，空心点表示这一拍没有新起音。";
  }
  function finish(commit) {
    stop();
    dlg.close();
    if (commit) apply(copy(s), t);
  }
  function action(a) {
    if (a.startsWith("track")) {
      t = Number(a.slice(5));
      refresh();
      return;
    }
    switch (a) {
      case "cancel":
        return finish(false);
      case "apply":
        return finish(true);
      case "play":
        return playing ? stop() : start();
      case "solo":
        solo = !solo;
        return refresh();
      case "write":
        write = !write;
        return paint();
      case "rest":
        return put(0);
      case "undo":
        return travel(undo, redo);
      case "redo":
        return travel(redo, undo);
      case "copy":
        clip = { t, values: tr().values.slice(at & ~3, (at & ~3) + 4) };
        paint();
        message("已复制当前小节。选中同声部的目标拍，再点粘贴。");
        return;
    }
    const v = tr().values;
    remember();
    switch (a) {
      case "up":
      case "down":
        tr().values = v.map((x) => transpose(x, a === "up" ? 1 : -1));
        break;
      case "left":
        v.push(v.shift());
        break;
      case "right":
        v.unshift(v.pop());
        break;
      case "reverse":
        v.reverse();
        break;
      case "clear":
        v.fill(0);
        break;
      case "paste":
        v.splice(at & ~3, 4, ...clip.values);
        break;
    }
    refresh();
  }
  function keyboard(e) {
    e.stopPropagation();
    if (e.isComposing || e.altKey) return;
    if (e.metaKey || e.ctrlKey) {
      if (e.code === "KeyZ") {
        e.preventDefault();
        action(e.shiftKey ? "redo" : "undo");
      }
      return;
    }
    const i = codes.indexOf(e.code);
    if (i >= 0 && i < pads.length) {
      e.preventDefault();
      if (!e.repeat) padPress(i);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (!e.repeat) put(0);
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      shiftCursor(at + (e.key === "ArrowLeft" ? -1 : 1), true);
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      shiftCursor(e.key === "Home" ? 0 : 31, true);
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      remember();
      const v = tr().values[at],
        d = e.key === "ArrowUp" ? 1 : -1;
      tr().values[at] = v ? transpose(v, d) : d > 0 ? pads[0].v : 0;
      if (tr().values[at]) preview(Score.pitch(s, t, at));
      refresh();
      return;
    }
  }
  function create() {
    dlg = document.createElement("dialog");
    dlg.id = "keys-editor";
    dlg.setAttribute("aria-labelledby", "ky-title");
    dlg.innerHTML =
      '<div class="ky-row"><h2 id="ky-title">逐拍精修</h2><small id="ky-mode"></small></div><div id="ky-tracks">' +
      names.map((n, i) => button("track" + i, n)).join("") +
      '</div><div class="ky-row ky-transport">' +
      button("play", "循环试听") +
      button("solo", "独听 · 关") +
      '<span id="ky-now"></span></div><div id="ky-roll" role="group" aria-label="32 拍曲线。左右移动，上下调音。">' +
      Array.from(
        { length: 32 },
        (_, i) =>
          '<button type="button" data-step="' +
          i +
          '"><small>' +
          pad(i + 1) +
          "</small><i></i><em></em></button>",
      ).join("") +
      '</div><div class="ky-row ky-read" aria-live="polite"><span id="ky-where"></span><b id="ky-note"></b><span id="ky-hit"></span></div><div id="ky-pads" role="group" aria-label="演奏键盘"></div><div class="ky-row">' +
      button("write", "逐拍录入") +
      button("rest", "休止 →") +
      button("copy", "复制小节") +
      button("paste", "粘贴小节") +
      '</div><p id="ky-hint"></p><div class="ky-row ky-tools"><b>整轨</b>' +
      button("down", "降一级") +
      button("up", "升一级") +
      button("left", "左移一拍") +
      button("right", "右移一拍") +
      button("reverse", "倒序") +
      button("clear", "清空") +
      '</div><p id="ky-warn"></p><div id="ky-status" role="status"></div><div class="ky-row ky-foot">' +
      button("undo", "撤销") +
      button("redo", "重做") +
      button("cancel", "取消") +
      button("apply", "应用") +
      "</div>";
    document.body.append(dlg);
    dlg.addEventListener("keydown", keyboard);
    dlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish(false);
    });
    dlg.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    dlg.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-pad]");
      if (!b || e.button !== 0) return;
      e.preventDefault();
      padPress(+b.dataset.pad);
    });
    dlg.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.ky) action(b.dataset.ky);
      if (b.dataset.step !== undefined) shiftCursor(+b.dataset.step);
      if (b.dataset.pad !== undefined && e.detail === 0)
        padPress(+b.dataset.pad);
    });
  }
  function open(options) {
    if (!dlg) create();
    if (dlg.open) return;
    s = copy(options.current());
    t = options.selected;
    apply = options.apply;
    at = 0;
    undo = [];
    redo = [];
    clip = null;
    write = true;
    solo = false;
    stop();
    refresh();
    dlg.showModal();
    dlg.scrollTop = 0;
  }
  return { open };
})();
