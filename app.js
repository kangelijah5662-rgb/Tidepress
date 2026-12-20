(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    sea = $("sea"),
    dialog = document.querySelector("dialog"),
    panel = $("panel"),
    clamp = (x) => Math.min(1, Math.max(0, x)),
    copy = structuredClone;
  const pristine = document.documentElement.cloneNode(true);
  const paths = {
    ensemble: "M3 8v8m4-12v16m5-14v12m5-15v18m4-13v8",
    keys: "M2 5h20v14H2z M7 5v14m5-14v14m5-14v14M6 6v6h2V6m8 0v6h2V6",
    arrange: "M3 4h10v4H3zM8 10h13v4H8zM3 16h14v4H3z",
    book: "M3 4h6l3 2 3-2h6v16h-6l-3 1-3-1H3z M12 6v15",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17h.01",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
    pen: "M4 16 16 4l4 4L8 20H4z M14 6l4 4",
    expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
    reset: "M6 5v14M19 5 8 12l11 7z",
    mix: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
    undo: "M4 10h10a6 6 0 0 1 0 12M9 5l-5 5 5 5",
    redo: "M20 10H10a6 6 0 0 0 0 12M15 5l5 5-5 5",
    close: "M5 5l14 14M19 5 5 19",
    compass: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 7l-3 7-6 3 3-7z",
    erase: "M3 14 14 3l7 7-10 11H9zM8 9l7 7m-5 5h11",
    play: "M7 4v16l13-8z",
    pause: "M6 5h4v14H6zM15 5h4v14h-4z",
    on: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14",
    off: "M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5",
  };
  const icon = (k) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' +
    (["play", "pause"].includes(k) ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[k] +
    '"/></svg>';
  document
    .querySelectorAll("[data-i]")
    .forEach((b) => b.insertAdjacentHTML("afterbegin", icon(b.dataset.i)));
  const names = ["古琴", "竹笛", "低弦", "潮鼓"],
    en = ["GUQIN", "DIZI", "STRINGS", "DRUMS"];
  const drawings = [
    "M5 34Q9 31 9 26L21 21Q25 23 29 17L67 4L74 13L36 32Q30 31 27 37L13 44Z M10 31L69 7M12 34L70 9M14 37L71 11M17 24L23 38M61 7L67 16M15 42v4m4-6v5",
    "M6 36L69 4L74 12L11 44Z M12 33l5 8m-2-10 5 9M61 8l5 8m-2-10 5 8M25 31l1 1m5-4 1 1m5-4 1 1m5-4 1 1m5-4 1 1m7-5 1 1M64 17q7 8-1 13l-2 12m4-13 2 13m-3-11v13",
    "M19 37Q9 22 25 21Q36 22 34 16Q34 10 43 13L65 2L68 6L47 20Q48 27 41 27Q34 26 35 33Q34 48 19 37Z M22 33L66 4M20 30l6 7M12 44L73 20M14 46L74 22M24 24q4 0 3 3m4 3q-2 1-1 4",
    "M12 20C12 8 61 8 61 20S12 32 12 20ZM12 20Q8 31 14 39Q36 50 59 39Q65 31 61 20M13 25Q36 38 60 25M13 35Q36 47 60 35M17 28l4 11 5-8 5 10 6-9 6 9 5-10 5 8 4-11M29 19L54 2M42 19L71 8",
  ];
  const presets = [
    ["小岞，潮生", 0, 90],
    ["风车转过北岸", 2, 15],
    ["渔港晚灯", 1, 245],
    ["石厝听雨", 0, 155],
  ];
  function mapped(title, scale, angle, blend = 0.42, route = null) {
    const s = Score.make(title, scale);
    s.angle = angle;
    const path = route ? Route.contours(route) : null;
    if (route) s.route = copy(route);
    const terrain = (j, i) => {
      const scan = Island[angle / 5][j][i] / 255;
      return path?.[j] ? 0.25 * scan + 0.75 * path[j][i] : scan;
    };
    s.blend = blend;
    s.tracks.forEach(
      (t, j) =>
        (t.values = t.values.map((v, i) =>
          v
            ? +(
                v * (1 - blend) +
                blend * (0.09 + 0.82 * terrain(j, i))
              ).toFixed(5)
            : 0,
        )),
    );
    return s;
  }
  let s = mapped(...presets[0]),
    selected = 0,
    pos = 0,
    playing = false,
    dirty = true,
    stroke = null,
    cursor = 0,
    undo = [],
    redo = [],
    timer,
    storage = true,
    busy = false;
  const embedded = $("embedded")?.textContent,
    key =
      "tidepress.v1" +
      (embedded
        ? "." +
          Array.from(embedded).reduce(
            (h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0,
            2166136261,
          )
        : "");
  let previous = null,
    damaged = false;
  if (embedded) s = Card.parse(embedded);
  try {
    previous = localStorage.getItem(key);
    if (previous !== null) s = Card.parse(previous);
  } catch {
    storage = false;
    damaged = true;
  }
  // Keep unreadable or conflicting originals before replacing any local data.
  // If storage is full the backup throws and the original remains untouched.
  function backup(name, raw) {
    if (raw !== null)
      localStorage.setItem(
        "tidepress.recovery." + Date.now() + "." + name,
        raw,
      );
  }
  function recovery() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith("tidepress.recovery."))
          data[k] = localStorage.getItem(k);
      }
    } catch {}
    return data;
  }
  function toast(t) {
    const e = $("toast");
    (dialog.open ? dialog : document.body).append(e);
    e.textContent = t;
    clearTimeout(timer);
    timer = setTimeout(() => (e.textContent = ""), 3200);
  }
  function save() {
    try {
      const current = localStorage.getItem(key),
        next = Card.pack(s);
      if (current !== next) {
        if (damaged || current !== previous) backup(key, current);
        localStorage.setItem(key, next);
      }
      previous = next;
      damaged = false;
      storage = true;
    } catch {
      storage = false;
    }
    $("saved").textContent = storage ? "已保存在本机" : "请导出备份";
  }
  function history(before = copy(s)) {
    undo.push(before);
    if (undo.length > 80) undo.shift();
    redo = [];
  }
  function changed() {
    dirty = true;
    if (playing) Sound.update(s);
    save();
    sync();
  }
  function load(next) {
    history();
    stop();
    pos = 0;
    s = next;
    close();
    changed();
  }
  function close() {
    dialog.close();
    document.body.append($("toast"));
  }
  function show(title, html) {
    $("heading").textContent = title;
    panel.innerHTML = html;
    if (!dialog.open) dialog.showModal();
  }
  function btn(a, t, cls = "") {
    return (
      '<button class="' + cls + '" data-act="' + a + '">' + t + "</button>"
    );
  }
  $("tracks").innerHTML = names
    .map(
      (n, i) =>
        '<div class="track"><button class="choose" data-act="track' +
        i +
        '"><svg aria-hidden="true" viewBox="0 0 80 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="' +
        drawings[i] +
        '"/></svg><div>' +
        n +
        "<small>" +
        en[i] +
        '</small></div></button><button data-act="mute' +
        i +
        '" aria-label="' +
        n +
        '静音"></button><input type="range" aria-label="' +
        n +
        '音量" min="0" max="100" data-vol="' +
        i +
        '"></div>',
    )
    .join("");
  function sync() {
    document.body.classList.toggle("night", s.ink === 3);
    $("routeButton").textContent = s.route ? "已绘路线 · 编辑" : "画路线";
    $("title").textContent = s.title;
    $("play").title = playing ? "暂停" : "播放";
    $("title").title = s.title;
    $("tempo").textContent = s.bpm;
    $("mode").textContent = Score.scales[s.scale];
    $("direction").innerHTML = icon("compass") + "岛屿取样 · " + s.angle + "°";
    $("play").innerHTML = icon(playing ? "pause" : "play");
    $("play").setAttribute("aria-label", playing ? "暂停" : "播放");
    document.querySelector("[data-act=undo]").disabled = !undo.length;
    document.querySelector("[data-act=redo]").disabled = !redo.length;
    document.querySelectorAll(".track").forEach((el, i) => {
      const [b, m, v] = el.children,
        t = s.tracks[i];
      el.classList.toggle("active", selected === i);
      b.setAttribute("aria-pressed", selected === i);
      m.innerHTML = icon(t.mute ? "off" : "on");
      m.setAttribute("aria-pressed", t.mute);
      v.value = Math.round(t.volume * 100);
    });
    dirty = true;
  }
  let transportToken = 0;
  function stop() {
    transportToken++;
    busy = false;
    Sound.stop();
    playing = false;
    sync();
  }
  async function play() {
    if (busy) return;
    if (playing) {
      pos = Sound.beat() % 32;
      stop();
      return;
    }
    busy = true;
    const token = ++transportToken;
    try {
      await Sound.start(s, pos);
      if (token !== transportToken) return;
      playing = true;
      sync();
    } finally {
      if (token === transportToken) busy = false;
    }
  }
  function seek(n) {
    const was = playing;
    stop();
    pos = n;
    if (was) play().catch(fail);
  }
  const stamp = (b) => {
    let t = Math.floor((b * 60) / s.bpm);
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  };
  let last = -1;
  function frame(now) {
    if ((playing && now - last > 30) || dirty) {
      last = now;
      if (playing) pos = ((Sound.beat() % 32) + 32) % 32;
      if (dialog.open && $("atlas")) Atlas.draw($("atlas"), s.angle, pos);
      if (dialog.open && $("listen"))
        $("listen").textContent = playing ? "暂停试听" : "播放试听";
      Art.draw(
        sea,
        s,
        playing || pos ? pos : -1,
        document.body.classList.contains("focus") ? -1 : selected,
      );
      $("seek").value = pos;
      $("time").textContent = stamp(pos) + " / " + stamp(32);
      $("bar").textContent =
        "循环  ·  " + (1 + Math.floor(pos / 4)) + " / 8 小节";
      dirty = false;
    }
    requestAnimationFrame(frame);
  }
  new ResizeObserver(() => (dirty = true)).observe(sea);

  $("seek").oninput = (e) => {
    if (playing) Sound.stop();
    const was = playing;
    playing = false;
    pos = +e.target.value;
    dirty = true;
    if (was) e.target.dataset.resume = "1";
  };
  $("seek").onchange = (e) => {
    pos = +e.target.value;
    if (e.target.dataset.resume) {
      delete e.target.dataset.resume;
      play().catch(fail);
    }
    sync();
  };
  function fail(e) {
    console.error(e);
    toast(e.message || "操作未完成");
  }
  function audition(i) {
    const t = s.tracks[selected];
    if (!playing && !t.mute && t.volume && t.values[i])
      Promise.resolve(
        Sound.preview(selected, Score.pitch(s, selected, i), t.volume),
      ).catch(fail);
  }
  function draw(e) {
    const r = sea.getBoundingClientRect(),
      x = clamp((e.clientX - r.left) / r.width),
      y = (e.clientY - r.top) / r.height,
      i = Math.round(x * 31),
      v = e.altKey ? 0 : Art.value(selected, x, y),
      a = stroke.i ?? i,
      b = stroke.v ?? v;
    for (let k = Math.min(a, i); k <= Math.max(a, i); k++)
      s.tracks[selected].values[k] =
        a === i ? v : b + ((v - b) * (k - a)) / (i - a);
    if (stroke.i !== i) audition(i);
    stroke.i = cursor = i;
    stroke.v = v;
    dirty = true;
    if (playing) Sound.update(s);
  }
  sea.onpointerdown = (e) => {
    if (stroke || e.button !== 0 || document.body.classList.contains("focus"))
      return;
    sea.setPointerCapture(e.pointerId);
    history();
    stroke = { id: e.pointerId };
    draw(e);
  };
  sea.onpointermove = (e) => {
    if (stroke?.id === e.pointerId) draw(e);
  };
  sea.onlostpointercapture = () => {
    stroke = null;
    changed();
  };
  sea.onkeydown = (e) => {
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Delete",
        "Backspace",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    if (["ArrowLeft", "ArrowRight"].includes(e.key))
      cursor = Math.max(
        0,
        Math.min(31, cursor + (e.key === "ArrowLeft" ? -1 : 1)),
      );
    else {
      history();
      let v = s.tracks[selected].values;
      v[cursor] =
        e.key === "ArrowUp"
          ? clamp(v[cursor] + 0.1)
          : e.key === "ArrowDown"
            ? clamp(v[cursor] - 0.1)
            : 0;
      changed();
    }
    audition(cursor);
    toast(
      names[selected] +
        " · 第 " +
        (cursor + 1) +
        " 拍 · " +
        Math.round(100 * s.tracks[selected].values[cursor]) +
        "%",
    );
  };
  window.Tide = {
    presets: presets.map((p) => mapped(...p)),
    current: () => copy(s),
  };
  const range = (id, label, min, max, step, value) =>
    '<label for="' +
    id +
    '">' +
    label +
    '　<output id="' +
    id +
    'Out">' +
    value +
    '</output></label><input type="range" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '">';
  const modes = () =>
    '<label for="scale">调式</label><select id="scale">' +
    Score.scales
      .map(
        (m, i) =>
          '<option value="' +
          i +
          '" ' +
          (s.scale === i ? "selected" : "") +
          ">" +
          m +
          "</option>",
      )
      .join("") +
    "</select>";
  let base = null,
    editing = null;
  document.addEventListener("input", (e) => {
    const el = e.target,
      id = el.id,
      n = +el.value;
    if (
      el.dataset.vol === undefined &&
      !["bpm", "space", "scale", "angle", "blend", "ink"].includes(id)
    )
      return;
    if (editing !== el) {
      history();
      editing = el;
    }
    if ($(id + "Out")) $(id + "Out").textContent = n;
    if (el.dataset.vol !== undefined)
      s.tracks[+el.dataset.vol].volume = n / 100;
    else if (id === "angle" || id === "blend") {
      const a = +$("angle").value,
        b = +$("blend").value / 100;
      const old = mapped(
          base.title,
          base.scale,
          base.angle,
          base.blend,
          base.route,
        ),
        next = mapped(base.title, base.scale, a, b, base.route);
      s.angle = a;
      s.blend = b;
      s.tracks.forEach(
        (t, j) =>
          (t.values = base.tracks[j].values.map((v, i) =>
            v
              ? clamp(v + (next.tracks[j].values[i] - old.tracks[j].values[i]))
              : 0,
          )),
      );
    } else if (id === "ink" && !n) delete s.ink;
    else s[id] = id === "space" ? n / 100 : n;
    changed();
  });
  document.addEventListener("change", () => (editing = null));
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function portable(state, song = null) {
    const doc = pristine.cloneNode(true);
    if (doc.querySelector("script[src]"))
      throw Error("请打开发行版「潮刻.html」制作单文件乐器");
    doc.querySelector("#album")?.remove();
    if (song) {
      const album = document.createElement("script");
      album.id = "album";
      album.type = "application/json";
      album.textContent = JSON.stringify(song).replaceAll("<", "\\u003c");
      doc.querySelector("head").append(album);
    }
    let el = doc.querySelector("#embedded");
    if (!el) {
      el = document.createElement("script");
      el.type = "application/json";
      el.id = "embedded";
      doc.querySelector("head").append(el);
    }
    el.textContent = Card.pack(state).replaceAll("<", "\\u003c");
    return new Blob(["<!doctype html>" + doc.outerHTML], {
      type: "text/html;charset=utf-8",
    });
  }
  let rendering = false,
    filmAbort = null;
  async function film(vertical) {
    if (rendering) return toast("请等待当前导出完成");
    const state = copy(s);
    rendering = true;
    filmAbort = new AbortController();
    show(
      "制作音乐短片",
      '<p id="percent">正在合成声音…</p><progress id="progress" max="100" value="0" style="width:100%"></progress>' +
        btn("close", "取消制作"),
    );
    try {
      const blob = await Film.render(
        state,
        vertical,
        (n) => {
          if ($("progress")) {
            $("progress").value = n;
            $("percent").textContent = n
              ? "正在编码画面 · " + n + "%"
              : "正在合成声音…";
          }
        },
        filmAbort.signal,
      );
      download(
        blob,
        state.title.replace(/[^a-zA-Z0-9一-龥，岞]/gu, "_") +
          (vertical ? "-竖屏" : "-横屏") +
          ".mp4",
      );
      close();
      toast("已生成 MP4 短片");
    } catch (e) {
      if (dialog.open && $("progress")) close();
      throw e;
    } finally {
      rendering = false;
      filmAbort = null;
    }
  }
  dialog.addEventListener("close", () => filmAbort?.abort());
  async function output(type) {
    if (rendering) return toast("正在制作，请稍候");
    const state = copy(s),
      name = state.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 55);
    rendering = true;
    toast("正在制作…");
    try {
      const blob = await {
        zip: () => Stems(state, (n) => toast("正在制作分轨 " + n + " / 4")),
        png: () => Card.png(state),
        weave: () => Weave.png(state),
        wav: () => Sound.wav(state),
        mid: () => Sound.midi(state),
        json: () => new Blob([Card.pack(state)], { type: "application/json" }),
        html: () => portable(state),
      }[type]();
      download(blob, type === "weave" ? name + "-织谱.png" : name + "." + type);
      close();
      toast(
        "已生成 " +
          (type === "weave" ? "织谱 PNG" : type.toUpperCase()) +
          " 文件",
      );
    } finally {
      rendering = false;
    }
  }
  function library() {
    let raw = null;
    try {
      raw = localStorage.getItem("tidepress.books");
      const list = JSON.parse(raw || "[]");
      if (!Array.isArray(list)) throw Error();
      const items = [];
      for (const value of list)
        try {
          items.push(Card.parse(value));
        } catch {}
      return { items, raw, damaged: items.length !== list.length };
    } catch {
      return { items: [], raw, damaged: true };
    }
  }
  function shelf() {
    return library().items;
  }
  function writeShelf(items) {
    const old = library();
    if (old.damaged) backup("books", old.raw);
    localStorage.setItem(
      "tidepress.books",
      JSON.stringify(items.map(Card.pack)),
    );
  }
  function book() {
    show(
      "我的曲册",
      btn("save", "收藏当前版本", "dark") +
        (embedded ? btn("original", "恢复收到时的原曲") : "") +
        (Object.keys(recovery()).length || library().damaged || damaged
          ? btn("recover", "导出存档恢复数据")
          : "") +
        btn("import", "打开图片、曲谱或漫游路线") +
        ($("album") ? btn("listenAlbum", "收听随附组曲") : "") +
        btn("journey", "走到灯亮　/　五站足迹 · 六段组曲") +
        "<p>小岞岛组曲</p>" +
        presets
          .map(([n], i) => btn("preset" + i, "0" + (i + 1) + "　" + n))
          .join("") +
        '<p>本机收藏</p><div id="list"></div>',
    );
    const list = $("list"),
      items = shelf();
    if (!items.length) list.textContent = "还没有收藏。重要作品请另存到文件。";
    items.forEach((t, i) => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = btn("open" + i, "") + btn("remove" + i, "移除");
      row.firstChild.textContent = t.title + " · " + t.bpm;
      row.firstChild.style.cssText =
        "white-space:normal;overflow-wrap:anywhere;text-align:left";
      list.append(row);
    });
  }
  let recorder = null,
    lastTake = null;
  async function record() {
    if (recorder) return recorder();
    const title = s.title.replace(/[^a-zA-Z0-9一-龥，岞]/gu, "_");
    recorder = () => {};
    try {
      recorder = await Live((blob) => finish(blob));
    } catch (e) {
      recorder = null;
      throw e;
    }
    const button = $("record"),
      start = Date.now();
    button.setAttribute("aria-pressed", "true");
    button.setAttribute("aria-label", "停止并保存录音");
    const update = () =>
      (button.lastElementChild.textContent =
        "停止 " + Math.floor((Date.now() - start) / 1000) + "s");
    update();
    const timer = setInterval(update, 500);
    function finish(blob) {
      clearInterval(timer);
      recorder = null;
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", "录下现场演奏");
      button.lastElementChild.textContent = "录音";
      lastTake = { blob, name: title + "-现场.wav" };
      download(blob, lastTake.name);
      toast("现场 WAV 已生成");
    }
    toast("正在录制，再按一次保存。满 10 分钟自动结束");
    if (!playing) await play();
  }
  window.addEventListener("beforeunload", (e) => {
    if (recorder) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  async function action(a, imported = null) {
    if (a.startsWith("out-")) return output(a.slice(4));
    const m = a.match(/^(track|mute|preset|open|remove)(\d+)$/);
    if (m) {
      const i = +m[2];
      switch (m[1]) {
        case "track":
          selected = i;
          sync();
          return;
        case "mute":
          history();
          s.tracks[i].mute = !s.tracks[i].mute;
          changed();
          return;
        case "preset":
          return load(mapped(...presets[i]));
        case "open":
          return load(shelf()[i]);
        case "remove": {
          const items = shelf();
          if (confirm("从本机曲册移除《" + items[i].title + "》？")) {
            items.splice(i, 1);
            writeShelf(items);
            book();
          }
          return;
        }
      }
    }
    switch (a) {
      case "record":
        return record();
      case "listen":
      case "play":
        return play();
      case "reset":
        return seek(0);
      case "close":
        return close();
      case "focus":
        document.body.classList.toggle("focus");
        return;
      case "undo":
      case "redo": {
        const [from, to] = a === "undo" ? [undo, redo] : [redo, undo];
        if (from.length) {
          to.push(copy(s));
          s = from.pop();
          changed();
        }
        return;
      }
      case "erase":
        history();
        s.tracks[selected].values.fill(0);
        changed();
        toast("已清空" + names[selected] + "，可撤销");
        return;
      case "featured":
        return action("journey");
      case "listenAlbum":
      case "journey":
        if (recorder) return toast("请先保存现场录音");
        close();
        stop();
        return Listening(
          a === "journey"
            ? Journey.song(Route.fromWalk(ExampleWalk))
            : JSON.parse($("album").textContent),
          (song) => action("arrange", song).catch(fail),
        );
      case "arrange":
        if (recorder) return toast("请先保存现场录音");
        return Arrange.open({
          song: imported,
          portable,
          current: () => copy(s),
          presets: Tide.presets,
          shelf,
          load,
          download,
          toast,
          stop,
        });
      case "book":
        return book();
      case "original":
        return load(Card.parse(embedded));
      case "recover": {
        const data = recovery();
        if (damaged) data.draft = previous;
        if (library().damaged) data.books = library().raw;
        return download(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
          "潮刻-存档恢复数据.json",
        );
      }
      case "save":
        writeShelf([s, ...shelf()]);
        book();
        toast("已收藏当前版本");
        return;
      case "import":
        $("file").click();
        return;
      case "hum":
        if (recorder) return toast("请先保存现场录音");
        close();
        stop();
        return Hum.open(copy(s), selected, (next, t) => {
          selected = t;
          load(next);
        });
      case "compose":
        show(
          "写一句成曲",
          '<form><label for="verse">写下想听见的一句话</label><input required maxlength="80" type="text" id="verse" placeholder="海风穿过石厝的窗"><p>文字决定乐句和节奏，岛屿取样为旋律添上起伏。相同的文字和设置可以重现同一首曲子。</p><button class="dark">谱成新曲</button></form>' +
            btn("hum", "从哼唱录音提取旋律"),
        );
        $("verse").focus();
        panel.querySelector("form").onsubmit = (e) => {
          e.preventDefault();
          const t = $("verse").value.trim();
          if (t) {
            const next = mapped(t, s.scale, s.angle, s.blend, s.route);
            if (s.ink) next.ink = s.ink;
            load(next);
          }
        };
        return;
      case "settings":
        show(
          "演奏设置",
          range("bpm", "速度 · BPM", 48, 144, 1, s.bpm) +
            modes() +
            '<label for="ink">版画时刻</label><select id="ink">' +
            ["日出", "薄雾", "晚霞", "月夜"]
              .map(
                (v, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  ((s.ink || 0) === i ? "selected" : "") +
                  ">" +
                  v +
                  "</option>",
              )
              .join("") +
            "</select>" +
            range(
              "space",
              "空间混响 · %",
              0,
              100,
              1,
              Math.round(s.space * 100),
            ) +
            btn("close", "完成", "dark"),
        );
        return;
      case "ensemble":
        if (recorder) return toast("请先保存现场录音");
        stop();
        return Ensemble.open(copy(s));
      case "keys":
        if (recorder) return toast("请先保存现场录音");
        stop();
        return Keys.open({
          current: () => copy(s),
          selected,
          apply: (next, track) => {
            selected = track;
            load(next);
          },
        });
      case "route": {
        if (recorder) return toast("请先保存现场录音");
        stop();
        return Route.open({
          imported,
          suite: (path) =>
            action("arrange", Journey.song(path, s.scale)).catch(fail),
          state: copy(s),
          apply: load,
          make: (path) => {
            const next = mapped(
              s.title,
              s.scale,
              s.angle,
              path ? s.blend || 0.42 : s.blend,
              path,
            );
            next.bpm = s.bpm;
            next.space = s.space;
            if (s.ink) next.ink = s.ink;
            next.tracks.forEach((t, i) => {
              t.volume = s.tracks[i].volume;
              t.mute = s.tracks[i].mute;
            });
            return next;
          },
        });
      }
      case "island":
        base = copy(s);
        dirty = true;
        show(
          "从哪个方向听小岞？",
          '<canvas id="atlas" width="780" height="350" aria-label="小岞建筑密度与当前扫描位置"></canvas>' +
            btn("listen", "播放试听", "dark").replace(
              "<button",
              '<button id="listen"',
            ) +
            "<p>将 7,027 栋建筑沿指定方向分成 32 段。正北为 0°，正东为 90°。播放时转动方向，可以听到聚落分布怎样改变乐句。</p>" +
            range("angle", "扫描方向 · 度", 0, 355, 5, s.angle) +
            range(
              "blend",
              "岛屿影响 · %",
              0,
              100,
              1,
              Math.round(100 * s.blend),
            ) +
            "<p>古琴取建筑总面积，竹笛取横向中心，低弦取聚落跨度，潮鼓取栋数。曲线经过平滑处理，休止拍保留。手绘偏移在音域内叠加。若已绘路线，地理部分由路线占 75%，方向扫描占 25%。</p>" +
            btn("close", "完成", "dark"),
        );
        return;
      case "print":
        download(Printable.make(s), "潮刻-单段排练谱.html");
        close();
        return;
      case "wide":
      case "tall":
        return film(a === "tall");
      case "take":
        if (lastTake) download(lastTake.blob, lastTake.name);
        return;
      case "export":
        show(
          "带走这片海",
          btn("out-html", "可演奏的单文件乐器　HTML", "dark") +
            btn("out-png", "藏有曲谱的明信片　PNG") +
            btn("out-weave", "可从压缩图片读回的织谱　PNG") +
            '<div class="filmButtons">' +
            btn("wide", "横屏 MP4") +
            btn("tall", "竖屏 MP4") +
            "</div>" +
            btn("out-wav", "立体声循环音频　WAV") +
            (lastTake ? btn("take", "再次保存最近一次现场录音　WAV") : "") +
            btn("out-mid", "多轨乐谱　MIDI") +
            btn("print", "可打印排练谱　HTML") +
            btn("out-zip", "漫游配乐 · 四条 WAV 分轨　ZIP") +
            btn("out-json", "工程备份　JSON") +
            "<p>发给朋友听，选 HTML。明信片请发原文件。织谱把音符织进图案，转成 JPG 也能尝试读回，请保留四边，宽度至少 1080 像素。MIDI 的音色由接收软件决定。分轨保留音量，忽略静音开关，分别限幅。可以在漫游游戏内直接载入 ZIP。</p>",
        );
        return;
      case "help":
        show(
          "怎样演奏潮刻",
          '<p>按播放或空格，听完八小节。选中下方乐器，沿它的浪线左右拖动。往上画音更高，潮鼓会更密。画到底或按住 Option 拖动可以留白。</p><p>数字 1–4 切换声部。聚焦画面后用左右键选拍，上下键调高低，删除键休止。⌘Z 撤销，⇧⌘Z 重做。按 Esc 退出沉浸。</p><p>点录音可以录下现场变化，只录乐器声音。再按一次保存。点「岛屿取样」改变扫描方向。点「写一句成曲」重新谱曲。把原版 PNG 或织谱拖回窗口可恢复乐谱。漫游游戏中按 P 导出的路线也能拖进来。点「写一句成曲」也能导入清唱录音。点「精修」可以逐拍弹奏，点「编曲」可以把多段连成整首。「合奏挑战」把当前曲子变成四键节奏游戏。在演奏设置里可切换日出、薄雾、晚霞和月夜。曲册保存在当前浏览器，换设备前请导出。</p><p>小岞岛日记衍生作品 · 合成音色与想象海景。建筑统计改编自 Che 等的 <a href="https://doi.org/10.6084/m9.figshare.28904453.v4" target="_blank" rel="noopener">3D-GloBFP</a>，按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 使用。</p>',
        );
        return;
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b) action(b.dataset.act).catch(fail);
  });
  document.addEventListener("keydown", (e) => {
    if (
      document.querySelector("dialog[open]") ||
      e.target.matches("input,select,textarea") ||
      e.isComposing
    )
      return;
    let a;
    if (e.code === "Space" && !e.target.matches("button")) a = "play";
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z")
      a = e.shiftKey ? "redo" : "undo";
    if (/^[1-4]$/.test(e.key) && !e.metaKey && !e.ctrlKey)
      a = "track" + (+e.key - 1);
    if (e.key === "Escape" && document.body.classList.contains("focus"))
      a = "focus";
    if (a) {
      e.preventDefault();
      action(a).catch(fail);
    }
  });
  async function read(f) {
    if (!f) return;
    if (f.size < 1000000 && f.name.toLowerCase().endsWith(".json")) {
      const data = JSON.parse(await f.text());
      if (data?.format === "TidePath/1") {
        const path = Route.fromWalk(data.points);
        close();
        await action("route", path);
        return;
      }
      if (data?.format === "TidepressSong/1") {
        close();
        await action("arrange", data);
        return;
      }
    }
    load(await Card.read(f));
  }
  $("file").onchange = (e) => {
    read(e.target.files[0]).catch(fail);
    e.target.value = "";
  };
  document.ondragover = (e) => e.preventDefault();
  document.ondrop = (e) => {
    e.preventDefault();
    const modal = document.querySelector("dialog[open]");
    if (modal && modal !== dialog) {
      alert("请先完成或关闭当前编辑，再导入文件。");
      return;
    }
    read(e.dataTransfer.files[0]).catch(fail);
  };
  dialog.oncancel = () => document.body.append($("toast"));
  sync();
  $("saved").textContent = storage
    ? previous
      ? "已保存在本机"
      : "编辑后自动保存"
    : "请导出备份";
  if (damaged) toast("本机草稿无法读取，原数据已保留");
  requestAnimationFrame(frame);
  if ($("album")) action("listenAlbum").catch(fail);
})();
