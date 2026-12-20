// Minimal two-track ISO BMFF writer. One contiguous chunk per track, constant
// frame durations, baseline AVC without B-frames and AAC-LC at 44.1 kHz.
window.Film = (() => {
  const text = (s) => Array.from(s, (c) => c.charCodeAt(0)),
    zero = (n) => Array(n).fill(0);
  const u16 = (n) => [(n >>> 8) & 255, n & 255],
    u32 = (n) => [n >>> 24, (n >>> 16) & 255, ...u16(n)];
  const join = (...a) => a.flat(),
    box = (name, ...parts) => {
      const body = join(...parts);
      return [...u32(body.length + 8), ...text(name), ...body];
    };
  const full = (name, flags, ...a) => box(name, u32(flags), ...a);
  const matrix = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].flatMap(u32);
  const desc = (id, bytes) => [id, bytes.length, ...bytes];
  function entry(t) {
    if (t.video)
      return box(
        "avc1",
        zero(6),
        u16(1),
        zero(16),
        u16(t.w),
        u16(t.h),
        u32(72 << 16),
        u32(72 << 16),
        zero(4),
        u16(1),
        zero(32),
        u16(24),
        u16(65535),
        box("avcC", t.config),
      );
    const dec = desc(
      4,
      join([64, 21, 0, 32, 0], u32(256000), u32(192000), desc(5, t.config)),
    );
    return box(
      "mp4a",
      zero(6),
      u16(1),
      zero(8),
      u16(2),
      u16(16),
      zero(4),
      u32(44100 * 65536),
      full("esds", 0, desc(3, join([0, 2, 0], dec, desc(6, [2])))),
    );
  }
  function track(t, offset, ms) {
    const n = t.samples.length,
      id = t.video ? 1 : 2;
    const table = box(
      "stbl",
      full("stsd", 0, u32(1), entry(t)),
      full("stts", 0, u32(1), u32(n), u32(t.step)),
      full("stsc", 0, u32(1), u32(1), u32(n), u32(1)),
      full(
        "stsz",
        0,
        u32(0),
        u32(n),
        t.samples.flatMap((b) => u32(b.length)),
      ),
      full("stco", 0, u32(1), u32(offset)),
      t.video ? full("stss", 0, u32(t.keys.length), t.keys.flatMap(u32)) : [],
    );
    const info = box(
      "minf",
      t.video ? full("vmhd", 1, zero(8)) : full("smhd", 0, zero(4)),
      box("dinf", full("dref", 0, u32(1), full("url ", 1))),
      table,
    );
    return box(
      "trak",
      full(
        "tkhd",
        7,
        zero(8),
        u32(id),
        zero(4),
        u32(ms),
        zero(12),
        u16(t.video ? 0 : 256),
        zero(2),
        matrix,
        u32((t.w || 0) * 65536),
        u32((t.h || 0) * 65536),
      ),
      box(
        "edts",
        full("elst", 0, u32(1), u32(ms), u32(t.skip || 0), u32(65536)),
      ),
      box(
        "mdia",
        full(
          "mdhd",
          0,
          zero(8),
          u32(t.rate),
          u32(n * t.step),
          u16(0x55c4),
          zero(2),
        ),
        full(
          "hdlr",
          0,
          zero(4),
          text(t.video ? "vide" : "soun"),
          zero(12),
          text("Tidepress"),
          [0],
        ),
        info,
      ),
    );
  }
  function mux(v, a, ms) {
    const f = box("ftyp", text("isom"), u32(512), text("isomiso2avc1mp41")),
      size = (t) => t.samples.reduce((n, b) => n + b.length, 0);
    const movie = (offset) =>
      box(
        "moov",
        full(
          "mvhd",
          0,
          zero(8),
          u32(1000),
          u32(ms),
          u32(65536),
          u16(256),
          zero(10),
          matrix,
          zero(24),
          u32(3),
        ),
        track(v, offset, ms),
        track(a, offset + size(v), ms),
      );
    const m = movie(f.length + movie(0).length + 8);
    return new Blob(
      [
        new Uint8Array(join(f, m, u32(8 + size(v) + size(a)), text("mdat"))),
        ...v.samples,
        ...a.samples,
      ],
      { type: "video/mp4" },
    );
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function painter(s, portrait) {
    const w = portrait ? 720 : 1280,
      h = portrait ? 1280 : 720,
      c = canvas(w, h),
      g = c.getContext("2d"),
      sea = canvas(w, portrait ? 830 : h);
    const events = Score.events(s).filter(
      (e) => !s.tracks[e.track].mute && s.tracks[e.track].volume > 0,
    );
    return {
      c,
      draw(beat) {
        g.fillStyle = "#f5eed9";
        g.fillRect(0, 0, w, h);
        Art.draw(sea, s, beat, -1);
        g.drawImage(sea, 0, portrait ? 213 : 0);
        const x = portrait ? 48 : 62,
          y = portrait ? 65 : 60;
        g.fillStyle = !portrait && s.ink === 3 ? "#ffda8d" : "#a63822";
        g.font = "bold 19px monospace";
        g.fillText("潮 刻    /    T I D E P R E S S", x, y);
        g.fillStyle = !portrait && s.ink === 3 ? "#fff0cd" : "#153936";
        g.font = "bold " + (portrait ? 60 : 64) + 'px "Songti SC",serif';
        g.fillText(s.title, x, y + 84, portrait ? 620 : 605);
        g.font = "19px monospace";
        g.fillText(
          "小岞岛   /   " +
            s.angle +
            "°    ·    " +
            s.bpm +
            " BPM    ·    " +
            Score.scales[s.scale],
          x,
          y + 123,
        );
        if (!portrait) {
          const shade = g.createLinearGradient(0, h - 145, 0, h);
          shade.addColorStop(0, "#102e3500");
          shade.addColorStop(0.55, "#102e35cb");
          shade.addColorStop(1, "#102e35ed");
          g.fillStyle = shade;
          g.fillRect(0, h - 145, w, 145);
        }
        const base = portrait ? 1112 : 652,
          span = w - 2 * x;
        g.fillStyle = portrait ? "#173837" : "#ffefd5";
        g.font = "18px monospace";
        g.fillText("0" + (1 + Math.floor(beat / 4)) + "   /   08", x, base);
        for (let i = 0; i < 32; i++) {
          g.globalAlpha = i <= beat ? 1 : 0.37;
          g.fillRect(
            x + (i * span) / 32,
            base + 25,
            span / 32 - 5,
            i % 4 ? 3 : 7,
          );
        }
        g.globalAlpha = 1;
        const names = ["古琴", "竹笛", "低弦", "潮鼓"];
        names.forEach((name, j) => {
          const active = events.some(
            (e) =>
              e.track === j &&
              beat >= e.beat &&
              beat < e.beat + Math.max(0.2, e.duration),
          );
          g.globalAlpha = active ? 1 : 0.44;
          g.fillText(name, w - x - 300 + j * 80, base);
        });
        g.globalAlpha = 1;
        if (portrait) {
          g.font = "17px monospace";
          g.fillText("XIAOZUO   /   ISLAND SCORE", x, 1225);
        }
      },
    };
  }
  // A score film has a moving map alongside the print. Only keep painters
  // for the current overlap, so a six-minute song needs at most two scenes.
  function sequence(song, layout) {
    const c = canvas(1280, 720),
      g = c.getContext("2d"),
      cache = new Map();
    const map = Route.background(),
      pad = (n) => String(n).padStart(2, "0");
    const poems = [
      "门闩轻响，天还没亮。",
      "巷口晾着昨夜的风。",
      "翻过这道岭，就看得见海。",
      "浪打上来，没过两行脚印。",
      "船还在远处，灯先回来了。",
      "推门的人，带进一屋海风。",
    ];
    const signature =
      song.rows.map((r) => r.score.title).join("/") ===
      "石阶未醒/巷口有风/过岭/潮满南湾/等一盏灯/回家";
    function scene(i) {
      const s = song.rows[i].score,
        sea = canvas(900, 510),
        sheet = canvas(1280, 720),
        p = sheet.getContext("2d");
      const trail = s.route ? Route.unpack(s.route) : null;
      const events = Score.events(s).filter(
        (e) => !s.tracks[e.track].mute && s.tracks[e.track].volume > 0,
      );
      return (beat) => {
        p.fillStyle = "#f6eedb";
        p.fillRect(0, 0, 1280, 720);
        Art.draw(sea, s, beat, -1);
        p.drawImage(sea, 0, 0);
        if (signature) {
          p.fillStyle = [
            "#405e8022",
            "#eba4420d",
            "#1b978611",
            "#d3592520",
            "#54226735",
            "#12264b60",
          ][i];
          p.fillRect(0, 0, 900, 510);
        }
        p.fillStyle = "#ad3924";
        p.font = "bold 18px monospace";
        p.fillText("潮 刻    /    T I D E P R E S S", 44, 558);
        p.fillStyle = "#193933";
        p.font = 'bold 58px "Songti SC",serif';
        p.fillText(s.title, 42, 636, 795);
        p.font = '21px "Songti SC",serif';
        p.fillText(
          signature
            ? poems[i]
            : "小岞岛   ·   " +
                Score.scales[s.scale] +
                "   ·   " +
                s.bpm +
                " BPM",
          45,
          682,
        );
        p.fillStyle = "#183b39";
        p.fillRect(900, 0, 380, 720);
        p.fillStyle = "#e7cf98";
        p.font = "18px monospace";
        p.fillText(
          "第 " + pad(i + 1) + " 段    /    " + pad(song.rows.length),
          934,
          60,
        );
        p.fillStyle = "#fff4d8";
        p.font = 'bold 35px "Songti SC",serif';
        p.fillText(song.title || "我的组曲", 934, 119, 312);
        p.font = "17px monospace";
        p.fillText(
          "小岞岛    ·    " + s.bpm + " BPM    ·    " + Score.scales[s.scale],
          934,
          164,
          312,
        );
        p.drawImage(map, 0, 0, 1000, 550, 934, 204, 312, 172);
        p.save();
        p.beginPath();
        p.rect(934, 204, 312, 172);
        p.clip();
        if (trail) {
          const drawPath = (path, color, width) => {
            p.strokeStyle = color;
            p.lineWidth = width;
            p.beginPath();
            path.forEach(([x, y], j) =>
              j
                ? p.lineTo(934 + x * 0.312, 204 + y * 0.312)
                : p.moveTo(934 + x * 0.312, 204 + y * 0.312),
            );
            p.stroke();
          };
          for (const row of song.rows)
            if (row.score.route)
              drawPath(Route.unpack(row.score.route), "#92533588", 1.4);
          drawPath(trail, "#b62e1c", 3);
          const u = (beat * 31) / 32,
            j = Math.floor(u),
            v = u - j,
            xy = trail[j].map(
              (n, k) => n + (trail[Math.min(31, j + 1)][k] - n) * v,
            );
          p.fillStyle = "#bf351e";
          p.strokeStyle = "#fff1cb";
          p.lineWidth = 3;
          p.beginPath();
          p.arc(934 + xy[0] * 0.312, 204 + xy[1] * 0.312, 7, 0, Math.PI * 2);
          p.fill();
          p.stroke();
        } else {
          p.translate(1090, 290);
          p.rotate((s.angle * Math.PI) / 180);
          p.fillStyle = "#b62e1c";
          p.fillRect(-220, 158 - beat * 10, 440, 2);
        }
        p.restore();
        p.font = "17px monospace";
        p.fillStyle = "#e7cf98";
        p.fillText(
          trail ? "沿途足迹" : "方向扫描   " + s.angle + "°",
          934,
          415,
        );
        ["古琴", "竹笛", "低弦", "潮鼓"].forEach((name, j) => {
          const y = 473 + j * 44;
          p.fillStyle = "#fff4d8";
          p.fillText(name, 934, y);
          for (const e of events)
            if (e.track === j) {
              const active = e.beat <= beat && e.beat + e.duration >= beat;
              p.fillStyle = active ? "#ffbd69" : "#79a89c";
              p.fillRect(
                998 + e.beat * 7.6,
                y - 9,
                Math.max(2, e.duration * 7.6 - 1),
                active ? 7 : 4,
              );
            }
          p.fillStyle = "#fff0c7";
          p.fillRect(998 + beat * 7.6, y - 16, 1, 19);
        });
        p.fillStyle = "#193832";
        p.fillRect(934, 641, 312, 1);
        p.fillStyle = "#c0d4c5";
        p.font = "13px sans-serif";
        p.fillText(
          "建筑统计改编自 Che 等 · 3D-GloBFP · CC BY 4.0",
          934,
          670,
          311,
        );
        return sheet;
      };
    }
    return {
      c,
      draw(sec) {
        const frame = sec * 44100;
        let i = layout.rows.findLastIndex((r) => r.start <= frame);
        i = Math.max(0, i);
        const overlap = i > 0 && frame < layout.rows[i - 1].end;
        const first = overlap ? i - 1 : i;
        for (const k of cache.keys()) if (k < first) cache.delete(k);
        for (let j = first; j <= i; j++) {
          if (!cache.has(j)) cache.set(j, scene(j));
          const s = song.rows[j].score,
            beat =
              (((frame - layout.rows[j].start) /
                Math.round((44100 * 1920) / s.bpm)) *
                32) %
              32;
          // A short dissolve at the musical midpoint keeps titles legible.
          const opacity =
            overlap && j === i
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    0.5 +
                      (frame -
                        (layout.rows[i].start + layout.rows[i - 1].end) / 2) /
                        15435,
                  ),
                )
              : 1;
          g.globalAlpha = opacity;
          g.drawImage(cache.get(j)(beat), 0, 0);
        }
        g.globalAlpha = 1;
        g.fillStyle = "#c44229";
        g.fillRect(0, 714, (1280 * frame) / layout.end, 6);
      },
    };
  }
  function render(s, portrait, progress, signal) {
    const { c, draw } = painter(s, portrait);
    return encode(
      c,
      (t) => draw((t * s.bpm) / 60),
      1920 / s.bpm,
      () => Sound.wav(s),
      progress,
      signal,
    );
  }
  function songFilm(song, layout, wav, progress, signal) {
    const { c, draw } = sequence(song, layout);
    return encode(c, draw, layout.end / 44100, () => wav, progress, signal);
  }
  // Some AAC encoders report zero timestamps despite inserting priming audio.
  // Measure a separate impulse through this browser's codec, never the song.
  let measured;
  async function priming(config) {
    if (measured !== undefined) return measured;
    if (!window.AudioDecoder) return 0;
    let peak = 0,
      index = 0,
      count = 0,
      failed = false,
      encoder,
      decoder;
    const error = () => (failed = true);
    try {
      decoder = new AudioDecoder({
        error,
        output: (frame) => {
          const samples = new Float32Array(frame.numberOfFrames);
          frame.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
          for (const v of samples) {
            if (Math.abs(v) > peak) {
              peak = Math.abs(v);
              index = count;
            }
            count++;
          }
          frame.close();
        },
      });
      decoder.configure({
        codec: config.codec,
        sampleRate: 44100,
        numberOfChannels: 2,
        description: new Uint8Array([18, 16]),
      });
      encoder = new AudioEncoder({
        error,
        output: (chunk) => decoder.decode(chunk),
      });
      encoder.configure(config);
      for (let i = 0; i < 10; i++) {
        const data = new Int16Array(2048);
        if (i === 2) data[0] = data[1] = 30000;
        const frame = new AudioData({
          format: "s16",
          sampleRate: 44100,
          numberOfFrames: 1024,
          numberOfChannels: 2,
          timestamp: Math.round((i * 1024e6) / 44100),
          data,
        });
        encoder.encode(frame);
        frame.close();
      }
      await encoder.flush();
      await decoder.flush();
      const skip = index - 2048;
      if (!failed && peak > 0.01 && skip >= 0 && skip <= 4096)
        return (measured = skip);
    } catch {
    } finally {
      if (encoder && encoder.state !== "closed") encoder.close();
      if (decoder && decoder.state !== "closed") decoder.close();
    }
    return 0;
  }
  async function encode(c, draw, seconds, audio, progress, signal) {
    const fps = 24,
      frames = Math.ceil(seconds * fps);
    const vc = {
      codec: "avc1.42001f",
      width: c.width,
      height: c.height,
      framerate: fps,
      bitrate: 5200000,
      latencyMode: "realtime",
      avc: { format: "avc" },
    };
    const ac = {
      codec: "mp4a.40.2",
      sampleRate: 44100,
      numberOfChannels: 2,
      bitrate: 192000,
    };
    if (
      !window.VideoEncoder ||
      !window.AudioEncoder ||
      !(await VideoEncoder.isConfigSupported(vc)).supported ||
      !(await AudioEncoder.isConfigSupported(ac)).supported
    )
      throw Error(
        "当前环境缺少 H.264 或 AAC 编码器，请用桌面 Chrome 打开单文件版导出",
      );
    const v = {
        video: true,
        w: c.width,
        h: c.height,
        rate: fps,
        step: 1,
        samples: [],
        keys: [],
      },
      a = { rate: 44100, step: 1024, samples: [], config: [18, 16] };
    let failure;
    function output(t) {
      return (chunk, meta) => {
        if (t.video && meta?.decoderConfig?.description)
          t.config = Array.from(new Uint8Array(meta.decoderConfig.description));
        if (!t.samples.length && !t.video)
          t.skip = Math.max(0, Math.round((-chunk.timestamp * 44100) / 1e6));
        if (t.video && chunk.type === "key") t.keys.push(t.samples.length + 1);
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        t.samples.push(data);
      };
    }
    const error = (e) => (failure = e),
      ve = new VideoEncoder({ output: output(v), error }),
      ae = new AudioEncoder({ output: output(a), error });
    const check = () => {
      if (failure) throw failure;
      if (signal?.aborted) throw Error("已取消影片制作");
    };
    try {
      progress(0);
      const pcm = new Int16Array(await (await audio()).arrayBuffer(), 44);
      check();
      const delay = await priming(ac);
      check();
      ae.configure(ac);
      for (let i = 0; i < pcm.length + 2 * delay; i += 2048) {
        const data = new Int16Array(2048);
        data.set(pcm.subarray(i, i + 2048));
        const frame = new AudioData({
          format: "s16",
          sampleRate: 44100,
          numberOfFrames: 1024,
          numberOfChannels: 2,
          timestamp: Math.round((i * 500000) / 44100),
          data,
        });
        ae.encode(frame);
        frame.close();
        if (ae.encodeQueueSize > 64) await new Promise((r) => setTimeout(r, 4));
        check();
      }
      await ae.flush();
      a.skip = Math.max(delay, a.skip || 0);
      ve.configure(vc);
      for (let i = 0; i < frames; i++) {
        check();
        draw(i / fps);
        const frame = new VideoFrame(c, {
          timestamp: Math.round((i * 1e6) / fps),
          duration: Math.round(1e6 / fps),
        });
        ve.encode(frame, { keyFrame: i % 48 === 0 });
        frame.close();
        while (ve.encodeQueueSize > 5) {
          await new Promise((r) => setTimeout(r, 5));
          check();
        }
        if (i % 8 === 0) {
          progress(Math.round((100 * i) / frames));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await ve.flush();
      check();
      if (!v.config || v.samples.length !== frames || !a.samples.length)
        throw Error("编码器未输出完整影片");
      return mux(v, a, Math.round(seconds * 1000));
    } finally {
      if (ve.state !== "closed") ve.close();
      if (ae.state !== "closed") ae.close();
    }
  }
  return { render, songFilm, sequence };
})();
