// A song embeds its scores. The shelf and editor can change independently.
window.Arrange = (() => {
  "use strict";
  const SR = 44100,
    LIMIT = 360 * SR,
    MAX = 16,
    KEY = "tidepress.arrangement.v1",
    FORMAT = "TidepressSong/1";
  const frames = (s) => Math.round((1920 * SR) / s.bpm);
  const clone = structuredClone,
    clean = (s) => Card.parse(Card.pack(s));
  const clock = (n) =>
    Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
  const check = (ok, msg = "编曲文件格式不正确") => {
    if (!ok) throw Error(msg);
  };
  const size = (s) => new Blob([JSON.stringify(s)]).size;
  function timeline(song) {
    let end = 0;
    const rows = song.rows.map(({ score, repeat }, i) => {
      const start = end - (i ? Math.round(song.fade * SR) : 0);
      end = start + frames(score) * repeat;
      return { start, end };
    });
    return { rows, end };
  }
  function validate(raw) {
    check(
      raw?.format === FORMAT &&
        typeof raw.title === "string" &&
        raw.title.length <= 64 &&
        Array.isArray(raw.rows) &&
        raw.rows.length <= MAX &&
        [0, 0.5, 1, 1.5, 2, 3, 4].includes(raw.fade),
    );
    const rows = raw.rows.map((r) => {
      check(Number.isInteger(r?.repeat) && r.repeat >= 1 && r.repeat <= 8);
      return { repeat: r.repeat, score: clean(r.score) };
    });
    const song = { format: FORMAT, title: raw.title, fade: raw.fade, rows };
    check(
      timeline(song).end <= LIMIT,
      "整曲最长 6 分钟，请减少重复次数或段落。",
    );
    check(size(song) <= 1000000, "编曲文件过大。");
    return song;
  }
  // Only the transition windows need fresh PCM. Repeats and untouched spans
  // are Blob slices, keeping the working set independent of total duration.
  async function edge(left, right, n) {
    const a = left
      ? new DataView(await left.slice(-4 * n).arrayBuffer())
      : null;
    const b = right
      ? new DataView(await right.slice(0, 4 * n).arrayBuffer())
      : null;
    const dst = new DataView(new ArrayBuffer(4 * n));
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1),
        u = Math.cos((x * Math.PI) / 2),
        v = Math.sin((x * Math.PI) / 2);
      for (let j = 4 * i; j < 4 * i + 4; j += 2) {
        let z =
          (a ? a.getInt16(j, true) * u : 0) + (b ? b.getInt16(j, true) * v : 0);
        if (a && b && Math.abs(z) > 29000)
          z =
            Math.sign(z) *
            (29000 + 3767 * Math.tanh((Math.abs(z) - 29000) / 3767));
        dst.setInt16(j, Math.round(z), true);
      }
    }
    return dst;
  }
  let queue = Promise.resolve();
  async function render(song, guard, progress) {
    const parts = [],
      cache = new Map(),
      total = timeline(song).end,
      fade = Math.round(song.fade * SR);
    let prev = null,
      header;
    for (const [i, row] of song.rows.entries()) {
      guard();
      progress(i + 1, song.rows.length);
      const key = Card.pack(row.score);
      if (!cache.has(key)) {
        // A running OfflineAudioContext cannot be interrupted. Ignore its
        // result on cancel and serialize retries to avoid stacking contexts.
        const next = queue.then(() => {
          guard();
          return Sound.wav(row.score, 1);
        });
        queue = next.then(
          () => {},
          () => {},
        );
        const wav = await next;
        guard();
        header = new DataView(await wav.slice(0, 44).arrayBuffer());
        check(
          wav.size === 44 + 4 * frames(row.score) &&
            header.getUint32(24, true) === SR &&
            header.getUint16(22, true) === 2 &&
            header.getUint16(34, true) === 16,
          "段落音频格式不匹配",
        );
        cache.set(key, wav.slice(44));
      }
      const pcm = new Blob(Array(row.repeat).fill(cache.get(key)));
      // With no overlap, taper both sides for 5 ms without moving the downbeat.
      const ramp = fade || Math.round(0.005 * SR);
      const head = i ? ramp : Math.round(0.025 * SR),
        tail = i === song.rows.length - 1 ? SR : ramp;
      if (i && !fade) parts.push(await edge(prev, null, ramp));
      parts.push(await edge(fade ? prev : null, pcm, head));
      parts.push(pcm.slice(head * 4, pcm.size - tail * 4));
      prev = pcm;
    }
    parts.push(await edge(prev, null, SR));
    guard();
    header.setUint32(4, 36 + total * 4, true);
    header.setUint32(40, total * 4, true);
    const wav = new Blob([header, ...parts], { type: "audio/wav" });
    check(wav.size === 44 + 4 * total, "整曲长度校验失败");
    return wav;
  }
  let dialog,
    api,
    song,
    sources = [],
    undo = [],
    task = null,
    result = null,
    url = "",
    saved = false;
  const $ = (id) => dialog.querySelector("#ar-" + id);
  const button = (act, label, disabled = false) =>
    '<button type="button" data-ar="' +
    act +
    '" ' +
    (disabled ? "disabled" : "") +
    ">" +
    label +
    "</button>";
  const msg = (text) => ($("status").textContent = text);
  function reset() {
    task = null;
    result = null;
    const audio = $("audio");
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    audio.hidden = true;
    if (url) URL.revokeObjectURL(url);
    url = "";
  }
  let previous = null,
    damaged = false;
  function save() {
    try {
      const raw = localStorage.getItem(KEY),
        next = JSON.stringify(song);
      if (raw !== null && raw !== next && (damaged || raw !== previous))
        localStorage.setItem(
          "tidepress.recovery." + Date.now() + ".arrangement",
          raw,
        );
      localStorage.setItem(KEY, next);
      previous = next;
      damaged = false;
      saved = true;
    } catch {
      saved = false;
    }
    $("save").textContent = saved
      ? "已保存在本机 · 重要作品请另存编曲"
      : "本机保存不可用，请另存编曲";
  }
  function change(next, remember = true) {
    next = validate(next);
    if (remember) {
      undo.push(song);
      if (undo.length > 20) undo.shift();
    }
    song = next;
    reset();
    save();
    draw();
    msg("");
  }
  function positions() {
    const t = $("audio").currentTime * SR,
      layout = timeline(song);
    let names = [];
    Array.from($("list").children).forEach((el, i) => {
      const { start, end } = layout.rows[i],
        active = !!url && t >= start && t < end;
      el.classList.toggle("ar-active", active);
      if (active)
        names.push(
          i +
            1 +
            " 段 · " +
            (1 + Math.floor((t - start) / frames(song.rows[i].score))) +
            " / " +
            song.rows[i].repeat +
            " 遍",
        );
    });
    $("where").textContent = names.join("  ⇄  ");
  }
  function draw() {
    const busy = !!task,
      layout = timeline(song);
    $("title").value = song.title;
    $("fade").value = song.fade;
    $("length").textContent =
      song.rows.length + " 段　" + clock(layout.end / SR) + " / 6:00";
    $("list").replaceChildren();
    song.rows.forEach(({ score, repeat }, i) => {
      const li = document.createElement("li");
      li.innerHTML =
        '<div class="ar-index">' +
        String(i + 1).padStart(2, "0") +
        '</div><div class="ar-name"><b></b><div></div></div><label>遍数 <select aria-label="第 ' +
        (i + 1) +
        ' 段遍数">' +
        Array.from(
          { length: 8 },
          (_, j) =>
            "<option " +
            (j + 1 === repeat ? "selected" : "") +
            ">" +
            (j + 1) +
            "</option>",
        ).join("") +
        '</select></label><div class="ar-tools">' +
        button("up", "上移", i === 0) +
        button("down", "下移", i === song.rows.length - 1) +
        button("edit", "载入工坊") +
        button("replace", "用当前替换") +
        button("remove", "移除") +
        "</div>";
      li.querySelector("b").textContent = score.title;
      li.querySelector(".ar-name div").textContent =
        clock(layout.rows[i].start / SR) +
        " 起 · " +
        score.bpm +
        " BPM · " +
        Score.scales[score.scale];
      li.dataset.index = i;
      for (const b of li.querySelectorAll("button"))
        b.setAttribute("aria-label", "第 " + (i + 1) + " 段" + b.textContent);
      $("list").append(li);
    });
    $("empty").hidden = !!song.rows.length;
    $("actions").innerHTML = busy
      ? button("cancel", "取消制作")
      : button("play", url ? "从头试听" : "试听整曲", !song.rows.length) +
        button("wav", "导出整曲 WAV", !song.rows.length) +
        button("movie", "整曲影片 MP4", !song.rows.length) +
        button("midi", "整曲 MIDI", !song.rows.length) +
        button("print", "排练谱 HTML", !song.rows.length) +
        button("album", "分享整曲 HTML", !song.rows.length) +
        button("json", "另存编曲") +
        button("import", "打开编曲");
    $("edit").disabled = busy;
    dialog.querySelector("[data-ar=undo]").disabled = !undo.length;
    dialog.querySelector("[data-ar=add]").disabled = song.rows.length >= MAX;
    positions();
  }
  function finish() {
    reset();
    dialog.close();
  }
  async function output(play, film = false) {
    if (task || !song.rows.length) return;
    if (!result) {
      const id = (task = {});
      draw();
      const guard = () => {
        if (task !== id) throw Error("已取消");
      };
      try {
        const file = await render(song, guard, (i, n) =>
          msg("正在合成第 " + i + " / " + n + " 段…"),
        );
        guard();
        result = file;
      } catch (e) {
        if (task === id) msg(e.message || "合成失败，请缩短编曲。");
        return;
      } finally {
        if (task === id) {
          task = null;
          draw();
        }
      }
    }
    if (film) {
      const id = (task = {});
      draw();
      try {
        const blob = await Film.songFilm(
          song,
          timeline(song),
          result,
          (n) => {
            if (task === id) msg("正在制作整曲影片 · " + n + "%");
          },
          {
            get aborted() {
              return task !== id;
            },
          },
        );
        if (task === id) {
          api.download(blob, filename() + ".mp4");
          msg("已生成整曲影片。");
        }
      } catch (e) {
        if (task === id) msg(e.message);
      } finally {
        if (task === id) {
          task = null;
          draw();
        }
      }
      return;
    }
    if (play) {
      const a = $("audio");
      if (!url) {
        url = URL.createObjectURL(result);
        a.src = url;
      }
      a.hidden = false;
      dialog.querySelector("[data-ar=play]").textContent = "从头试听";
      a.scrollIntoView({ block: "nearest" });
      a.currentTime = 0;
      positions();
      msg("可拖动进度条跳到任意段落。");
      try {
        await a.play();
      } catch {
        if (url) msg("请点播放器的播放键。");
      }
    } else {
      api.download(result, filename() + ".wav");
      msg("已生成整曲 WAV。");
    }
  }
  function filename() {
    return (song.title.trim() || "我的编曲").replace(
      /[\\/:*?"<>|\u0000-\u001f]/g,
      "_",
    );
  }
  async function action(act, i) {
    if (act === "close") return finish();
    if (act === "cancel") {
      task = null;
      draw();
      msg("已取消。正在合成的单段会在后台收尾。");
      return;
    }
    if (task) return;
    if (act === "album")
      return api.download(
        api.portable(song.rows[0].score, song),
        filename() + ".html",
      );
    if (act === "midi")
      return api.download(SongMidi.make(song), filename() + ".mid");
    if (act === "print")
      return api.download(Printable.make(song), filename() + "-排练谱.html");
    if (act === "movie") return output(false, true);
    if (act === "play" || act === "wav") return output(act === "play");
    if (act === "import") return $("file").click();
    if (act === "json") {
      api.download(
        new Blob([JSON.stringify(song)], { type: "application/json" }),
        filename() + ".tide-song.json",
      );
      msg("已生成编曲文件。");
      return;
    }
    if (act === "undo") return change(undo.pop(), false);
    if (act === "edit") {
      const copy = clone(song.rows[i].score);
      finish();
      api.load(copy);
      api.toast("已载入副本。编辑后回到编曲，点「用当前替换」。");
      return;
    }
    const next = clone(song),
      rows = next.rows;
    switch (act) {
      case "add":
        rows.push({ score: sources[+$("source").value], repeat: 1 });
        break;
      case "replace":
        rows[i].score = api.current();
        break;
      case "remove":
        rows.splice(i, 1);
        break;
      case "up":
      case "down": {
        const j = i + (act === "up" ? -1 : 1);
        [rows[i], rows[j]] = [rows[j], rows[i]];
        i = j;
        break;
      }
      default:
        return;
    }
    change(next);
    if (act === "add") i = rows.length - 1;
    const li = $("list").children[Math.min(i, rows.length - 1)];
    if (li)
      (
        li.querySelector('[data-ar="' + act + '"]:enabled') ||
        li.querySelector("select")
      ).focus();
    else $("source").focus();
  }
  function create() {
    dialog = document.createElement("dialog");
    dialog.id = "arranger";
    dialog.setAttribute("aria-labelledby", "ar-heading");
    dialog.innerHTML =
      '<div class="ar-row"><h2 id="ar-heading">编曲</h2>' +
      button("close", "关闭") +
      '</div><fieldset id="ar-edit"><input id="ar-title" type="text" maxlength="64" aria-label="曲名" placeholder="给整曲起个名字"><div class="ar-row"><select id="ar-source" aria-label="选择要添加的曲谱"></select>' +
      button("add", "添加一段") +
      '</div><div class="ar-row"><label>段间交叠 <select id="ar-fade">' +
      [0, 0.5, 1, 1.5, 2, 3, 4]
        .map(
          (n) =>
            '<option value="' +
            n +
            '">' +
            (n ? n + " 秒" : "直连") +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      button("undo", "撤销") +
      '</div><ol id="ar-list"></ol><p id="ar-empty">从当前作品、预设或曲册添加第一段。</p><p>每段保存独立副本，按遍数完整循环。载入工坊会切换当前作品，编辑后可回来替换该段。最多 16 段。</p></fieldset><div class="ar-bottom"><div class="ar-row"><b id="ar-length"></b><span id="ar-where"></span></div><audio id="ar-audio" controls hidden aria-label="整曲试听"></audio><div id="ar-actions"></div><input id="ar-file" type="file" accept=".json,application/json" hidden><div id="ar-status" role="status"></div><div id="ar-save"></div></div>';
    document.body.append(dialog);
    dialog.addEventListener("keydown", (e) => e.stopPropagation());
    dialog.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      msg("请用「打开编曲」选择文件。");
    });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish();
    });
    dialog.onclick = (e) => {
      const b = e.target.closest("[data-ar]");
      if (b)
        action(b.dataset.ar, Number(b.closest("li")?.dataset.index)).catch(
          (err) => msg(err.message),
        );
    };
    $("audio").ontimeupdate = positions;
    $("audio").onended = positions;
    $("title").oninput = () => {
      song.title = $("title").value;
      save();
    };
    $("fade").onchange = () => {
      try {
        change({ ...song, fade: +$("fade").value });
      } catch (e) {
        draw();
        msg(e.message);
      }
    };
    $("list").onchange = (e) => {
      const i = +e.target.closest("li").dataset.index,
        next = clone(song);
      next.rows[i].repeat = +e.target.value;
      try {
        change(next);
      } catch (err) {
        draw();
        msg(err.message);
      }
      $("list").children[i].querySelector("select").focus();
    };
    $("file").onchange = async () => {
      const f = $("file").files[0];
      $("file").value = "";
      if (!f || task) return;
      const before = song;
      try {
        check(f.size <= 1000000, "文件超过 1 MB。");
        const parsed = validate(JSON.parse(await f.text()));
        if (!dialog.open || task || before !== song) return;
        change(parsed);
        msg("已打开编曲。可撤销恢复上一版。");
      } catch (e) {
        msg("无法打开。请使用编曲 JSON 文件。" + e.message);
      }
    };
  }
  function open(options) {
    if (!dialog) create();
    if (dialog.open) return;
    api = options;
    api.stop();
    let notice = "";
    if (!song) {
      try {
        const data = (previous = localStorage.getItem(KEY));
        if (data) song = validate(JSON.parse(data));
      } catch {
        damaged = true;
        notice = "未能恢复本机编曲，请打开备份。";
      }
      song ??= validate({
        format: FORMAT,
        title: "我的组曲",
        fade: 1.5,
        rows: [{ score: api.current(), repeat: 1 }],
      });
      if (!notice) save();
      else $("save").textContent = "请另存编曲";
    }
    if (options.song) {
      change(options.song);
      notice = "已载入整曲，可撤销恢复上一版。";
    }
    sources = [];
    $("source").replaceChildren();
    for (const [group, items] of [
      ["当前", [api.current()]],
      ["预设", api.presets],
      ["曲册", api.shelf()],
    ]) {
      for (const score of items) {
        const opt = new Option(
          group + " · " + score.title,
          String(sources.length),
        );
        sources.push(score);
        $("source").add(opt);
      }
    }
    draw();
    msg(notice);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  return {
    open,
    listening(raw) {
      const song = validate(raw);
      return {
        song,
        layout: timeline(song),
        render: (guard, progress) => render(song, guard, progress),
      };
    },
  };
})();
