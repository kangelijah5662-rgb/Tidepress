// Tidepress · acoustic miniatures. No samples, services, or external dependencies.
(() => {
  "use strict";
  const SR = 44100,
    TAU = Math.PI * 2,
    sin = Math.sin,
    exp = Math.exp;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const copy = (s) => JSON.parse(JSON.stringify(s));
  function noise(seed) {
    let x = seed | 1;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return x / 2147483648;
    };
  }
  // A damped resonator for the wooden cavity, bamboo air column and drum shell.
  function mode(f, width) {
    const r = exp((-Math.PI * width) / SR),
      a = 2 * r * Math.cos((TAU * f) / SR),
      b = r * r;
    const k = Math.sqrt(1 - b) * sin((TAU * f) / SR);
    let y = 0,
      z = 0;
    return (x) => {
      const v = k * x + a * y - b * z;
      z = y;
      y = v;
      return v;
    };
  }
  // The ensemble shares one band-limited harmonic shape. Interpolation avoids
  // evaluating eighteen oscillators for every frame on the main thread.
  const table = Float32Array.from({ length: 4097 }, (_, i) => {
    const a = (TAU * i) / 4096;
    return (
      sin(a) +
      0.43 * sin(2 * a) +
      0.21 * sin(3 * a) +
      0.106 * sin(4 * a) +
      0.065 * sin(5 * a) +
      0.034 * sin(7 * a)
    );
  });
  function silk(out, f, hold, rnd) {
    // Off-centre pluck, stiff upper partials and a second, sympathetic string.
    const p = 0.16 + 0.09 * rnd(),
      body = mode(340, 96),
      bridge = mode(1260, 350);
    const fall = 1.8 * Math.pow(220 / f, 0.29);
    const times = new Float64Array(out.length);
    for (let i = 0; i < times.length; i++)
      times[i] = i / SR + 0.00068 * (1 - exp((-i * 29) / SR));
    for (let h = 1; h <= 19 && h * f < 15700; h++) {
      const w = TAU * f * h * Math.sqrt(1 + 0.000048 * h * h);
      let amp = (0.49 * sin(Math.PI * h * p)) / Math.pow(h, 1.22);
      const damp = exp(-(1 + 0.29 * h + 0.045 * h * h) / (SR * fall));
      for (let i = 0; i < out.length && Math.abs(amp) > 1e-6; i++) {
        out[i] += amp * sin(w * times[i]);
        amp *= damp;
      }
    }
    for (let i = 0; i < out.length; i++) {
      const t = i / SR,
        n = rnd(),
        touch = n * (exp(-t * 90) + 0.12 * exp(-t * 9));
      const ring =
        0.046 * sin(TAU * f * 0.997 * t) * (1 - exp(-t * 9)) * exp(-t * 1.65);
      out[i] =
        (out[i] + ring + 0.14 * body(touch) + 0.11 * bridge(touch)) *
        clamp(t * 520) *
        exp(-Math.max(0, t - hold) * 3.8);
    }
  }
  function bamboo(out, f, hold, rnd) {
    const air = mode(f, 120),
      hiss = mode(2900, 1450),
      reed = mode(f * 2, 270);
    const speed = 5.1 + 0.45 * rnd();
    let phase = 0,
      drift = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR,
        n = rnd(),
        v = sin(TAU * speed * t) * clamp((t - 0.16) * 2.6);
      drift = 0.999 * drift + 0.001 * n;
      phase +=
        ((TAU * f) / SR) *
        (1 - 0.021 * exp(-t * 27) + 0.0037 * v + 0.034 * drift);
      const env = (1 - exp(-t * 19)) * exp(-Math.max(0, t - hold) * 9);
      const edge = 0.64 + 0.36 * exp(-t * 4);
      const tone =
        sin(phase) +
        edge *
          (0.29 * sin(2 * phase) +
            0.15 * sin(3 * phase) +
            0.051 * sin(4 * phase) +
            0.025 * sin(5 * phase));
      out[i] =
        env *
        (0.177 * tone * (1 + 0.055 * v + drift) +
          0.056 * air(n) +
          0.015 * reed(n) +
          (0.012 + 0.046 * exp(-t * 17)) * hiss(n));
    }
  }
  function bowed(out, f, hold, rnd) {
    const rosin = mode(820, 400);
    for (let j = -1; j <= 1; j++) {
      let a = rnd() * 3,
        offset = rnd() * 3;
      const w = ((TAU * f) / SR) * (1 + j * 0.005);
      for (let i = 0; i < out.length; i++) {
        const t = i / SR;
        a += w * (1 + 0.0022 * sin((27 + j) * t + offset) + 0.001 * sin(7 * t));
        const phase = a * (4096 / TAU),
          k = Math.floor(phase),
          idx = k & 4095;
        out[i] +=
          0.077 * (table[idx] + (phase - k) * (table[idx + 1] - table[idx]));
      }
    }
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      out[i] =
        (out[i] + 0.009 * rosin(rnd())) *
        (1 - exp(-t * 6)) *
        exp(-Math.max(0, t - hold) * 3.4) *
        (0.95 + 0.05 * sin(t * 4));
    }
  }
  function skin(out, key, hold, rnd) {
    const wood = mode(670, 290),
      metal = mode(6700, 2600),
      air = mode(9900, 3500);
    let prev = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR,
        n = rnd(),
        bright = n - prev;
      prev = n;
      let x;
      if (key === 42)
        x = (0.14 * bright + 0.09 * metal(n)) * clamp(t * 170) * exp(-t * 26);
      else if (key === 49)
        x =
          (0.054 * bright +
            0.084 * metal(n) +
            0.056 * air(n) +
            0.012 * sin(23753 * t) * sin(19443 * t)) *
          (1 - exp(-t * 51)) *
          exp(-t * 1.86);
      else if (key === 37)
        x =
          (0.25 * wood(n) +
            0.24 * sin(1510 * TAU * t) +
            0.18 * sin(1030 * TAU * t)) *
            exp(-t * 49) +
          0.17 * bright * exp(-t * 210);
      else {
        const f = key === 45 ? 105 : 61,
          a = TAU * (f * t + 1.45 * (1 - exp(-t * 42)));
        x =
          0.53 * sin(a) * exp(-t * 5.6) +
          0.21 * sin(a * 1.49) * exp(-t * 11) +
          0.13 * wood(n) * exp(-t * 44) +
          0.047 * n * exp(-t * 85);
      }
      out[i] = x * clamp(t * 730);
    }
  }
  const cache = new Map();
  function sample(ctx, track, key, duration) {
    const hold =
      track === 3 ? 0 : Math.max(0.06, Math.round(duration * 100) / 100);
    const id = [track, key, hold].join("/");
    if (cache.has(id)) return cache.get(id);
    const length =
      track === 3
        ? key === 49
          ? 3.6
          : key === 42 || key === 37
            ? 0.32
            : 1.5
        : hold + [1.55, 0.78, 1.65][track];
    const buf = ctx.createBuffer(1, Math.ceil(length * SR), SR),
      data = buf.getChannelData(0);
    [silk, bamboo, bowed, skin][track](
      data,
      track === 3 ? key : 440 * 2 ** ((key - 69) / 12),
      hold,
      noise(7231 + key * 101 + track),
    );
    for (let j = 0; j < 440; j++) data[data.length - 1 - j] *= j / 440;
    if (cache.size >= 140) cache.delete(cache.keys().next().value);
    cache.set(id, buf);
    return buf;
  }
  const impulses = new Map();
  let capture;
  function hall(ctx) {
    const SR = ctx.sampleRate;
    if (impulses.has(SR)) return impulses.get(SR);
    const impulse = ctx.createBuffer(2, SR * 3, SR);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c),
        rnd = noise(4523 + c * 26);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / SR - 0.021;
        if (t < 0) continue;
        low = 0.61 * low + 0.39 * rnd();
        d[i] = 0.03 * low * exp(-t * 2.5) * clamp(t * 23);
      }
      [37, 63, 97, 151].forEach(
        (ms, j) =>
          (d[Math.round((SR * (ms + c * (j % 2 ? 4 : -3))) / 1000)] +=
            0.27 * (-0.74) ** j),
      );
    }
    impulses.set(SR, impulse);
    return impulse;
  }
  function gain(ctx, v, dest) {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(dest);
    return g;
  }
  const saturate = (x) => 0.94 * Math.tanh(1.86 * x);
  function mix(ctx, offline) {
    let output = ctx.destination;
    if (!offline) {
      const limit = ctx.createWaveShaper();
      limit.curve = Float32Array.from({ length: 8193 }, (_, i) =>
        saturate(i / 2048 - 2),
      );
      limit.connect(output);
      capture ??= ctx.createGain();
      limit.connect(capture);
      output = gain(ctx, 0.5, limit);
    }
    const master = gain(ctx, 1, output),
      reverb = ctx.createConvolver();
    reverb.normalize = false;
    reverb.buffer = hall(ctx);
    reverb.connect(master);
    const wet = gain(ctx, 0, reverb);
    const channels = [-0.27, 0.23, -0.04, 0.13].map((pan, i) => {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(master);
      p.connect(gain(ctx, [0.85, 1, 0.53, 0.69][i], wet));
      return gain(ctx, 0, p);
    });
    return { master, channels, wet, voices: new Set() };
  }
  function levels(ctx, bus, s, instant = false) {
    const set = (g, v) =>
      instant
        ? (g.gain.value = v)
        : g.gain.setTargetAtTime(v, ctx.currentTime, 0.017);
    set(bus.wet, s.space * 0.86);
    bus.channels.forEach((g, i) =>
      set(g, s.tracks[i].mute ? 0 : s.tracks[i].volume),
    );
  }
  function note(ctx, bus, e, time, spb, preview = false, offset = 0) {
    const src = ctx.createBufferSource();
    src.buffer = sample(ctx, e.track, e.midi, e.duration * spb);
    const amp = gain(
      ctx,
      e.velocity,
      preview ? bus.master : bus.channels[e.track],
    );
    src.connect(amp);
    const voice = { src, time };
    bus.voices.add(voice);
    src.onended = () => {
      bus.voices.delete(voice);
      amp.disconnect();
      src.disconnect();
    };
    if (offset > 0) {
      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(e.velocity, time + 0.012);
    }
    src.start(time, offset);
    return src.buffer.duration;
  }
  let ctx,
    bus,
    state,
    events = [],
    timer = null,
    anchor = 0,
    origin = 0,
    spb = 1,
    until = 0,
    playing = false,
    serial = 0,
    paused = 0;
  function unlock() {
    if (!ctx) {
      ctx = new AudioContext();
      bus = mix(ctx, false);
    }
    return ctx.resume();
  }
  const beat = () =>
    playing ? origin + Math.max(0, ctx.currentTime - anchor) / spb : paused;
  function tick() {
    if (!playing) return;
    const from = Math.max(until, beat() - 0.04),
      to = beat() + 0.17;
    for (let lap = Math.floor(from / 32); lap <= Math.floor(to / 32); lap++) {
      for (const e of events) {
        const b = lap * 32 + e.beat;
        if (b >= from && b < to)
          note(ctx, bus, e, anchor + (b - origin) * spb, spb);
      }
    }
    until = to;
  }
  function stop() {
    serial++;
    paused = beat();
    playing = false;
    clearInterval(timer);
    if (!bus) return;
    const old = bus;
    bus = null;
    old.master.gain.setTargetAtTime(0, ctx.currentTime, 0.009);
    setTimeout(() => {
      old.master.disconnect();
      for (const v of old.voices) v.src.stop();
    }, 90);
  }
  async function start(s, b = 0) {
    stop();
    const token = serial;
    const ready = unlock();
    if (!bus) bus = mix(ctx, false);
    state = copy(s);
    await ready;
    if (token !== serial) return;
    events = Score.events(state);
    spb = 60 / state.bpm;
    levels(ctx, bus, state, true);
    origin = until = Math.max(0, b);
    // Prepare the opening chord before starting the clock, so expensive first
    // notes cannot spread a simultaneous attack on a cold browser.
    for (const e of events)
      if (((e.beat - (origin % 32) + 32) % 32) * spb < 0.19)
        sample(ctx, e.track, e.midi, e.duration * spb);
    // Seeking into a held note must not leave a hole until its next attack.
    // Prepare before anchoring the clock, then enter the existing envelope.
    const held = [];
    if (origin % 32 > 0)
      for (const e of events) {
        const age = (origin % 32) - e.beat;
        if (
          age > 0 &&
          age < e.duration &&
          age * spb < sample(ctx, e.track, e.midi, e.duration * spb).duration
        )
          held.push([e, age * spb]);
      }
    anchor = ctx.currentTime + 0.035;
    for (const [e, offset] of held)
      note(ctx, bus, e, anchor, spb, false, offset);
    playing = true;
    tick();
    timer = setInterval(tick, 30);
  }
  function update(s) {
    state = copy(s);
    if (!bus) return;
    levels(ctx, bus, state);
    if (!playing) return;
    const now = ctx.currentTime,
      b = beat();
    for (const v of bus.voices) if (v.time > now) v.src.stop();
    origin = until = b;
    anchor = Math.max(now, anchor);
    spb = 60 / state.bpm;
    events = Score.events(state);
    tick();
  }
  async function preview(track, midi, volume = 1) {
    await unlock();
    if (!bus) bus = mix(ctx, false);
    note(
      ctx,
      bus,
      { track, midi, duration: 0.48, velocity: 0.51 * clamp(volume) },
      ctx.currentTime,
      1,
      true,
    );
  }
  // Render linear tails into the next cycle, then fold them back before limiting.
  async function wav(s, loops = 1) {
    s = copy(s);
    const unit = 60 / s.bpm,
      N = Math.round(32 * unit * SR),
      list = Score.events(s);
    const tail = 6 + Math.max(0, ...list.map((e) => e.duration * unit));
    const off = new OfflineAudioContext(2, N + Math.ceil(tail * SR), SR),
      m = mix(off, true);
    levels(off, m, s, true);
    let slice = performance.now();
    for (const e of list)
      if (!s.tracks[e.track].mute) {
        note(off, m, e, e.beat * unit, unit);
        if (performance.now() - slice > 25) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          slice = performance.now();
        }
      }
    const rendered = await off.startRendering(),
      pcm = new ArrayBuffer(N * 4),
      view = new DataView(pcm);
    for (let c = 0; c < 2; c++) {
      const d = rendered.getChannelData(c);
      for (let i = 0; i < N; i++) {
        let v = d[i];
        for (let j = i + N; j < d.length; j += N) v += d[j];
        view.setInt16(i * 4 + 2 * c, Math.round(32767 * saturate(v)), true);
      }
    }
    loops = Math.max(1, Math.floor(loops));
    const header = new ArrayBuffer(44),
      h = new DataView(header);
    const tag = (p, t) =>
      [...t].forEach((ch, i) => h.setUint8(p + i, ch.charCodeAt(0)));
    tag(0, "RIFF");
    tag(8, "WAVEfmt ");
    tag(36, "data");
    for (const [p, v] of [
      [4, 36 + pcm.byteLength * loops],
      [16, 16],
      [24, SR],
      [28, 4 * SR],
      [40, pcm.byteLength * loops],
    ])
      h.setUint32(p, v, true);
    for (const [p, v] of [
      [20, 1],
      [22, 2],
      [32, 4],
      [34, 16],
    ])
      h.setUint16(p, v, true);
    return new Blob([header, ...Array(loops).fill(pcm)], { type: "audio/wav" });
  }
  function midi(s, loops = 1) {
    const ppq = 480,
      end = 32 * ppq * Math.max(1, Math.floor(loops)),
      us = Math.round(60000000 / s.bpm);
    const ascii = (t) => Array.from(new TextEncoder().encode(t));
    const long = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const vlq = (n) => {
      const a = [n & 127];
      while ((n >>= 7)) a.unshift(128 | (n & 127));
      return a;
    };
    const chunk = (a) => [...ascii("MTrk"), ...long(a.length), ...a];
    const name = (t) => [0, 255, 3, ...vlq(ascii(t).length), ...ascii(t)];
    const finish = (delta) => [...vlq(delta), 255, 47, 0];
    const bytes = [
      ...ascii("MThd"),
      0,
      0,
      0,
      6,
      0,
      1,
      0,
      5,
      1,
      224,
      ...chunk([
        ...name("Tidepress"),
        0,
        255,
        81,
        3,
        ...long(us).slice(1),
        0,
        255,
        88,
        4,
        4,
        2,
        24,
        8,
        ...finish(end),
      ]),
    ];
    const list = Score.events(s);
    s.tracks.forEach((track, i) => {
      const ch = [0, 1, 2, 9][i],
        a = name(["Guqin", "Bamboo", "Strings", "Drums"][i]);
      if (i !== 3) a.push(0, 192 + ch, [107, 73, 48][i]);
      a.push(
        0,
        176 + ch,
        7,
        Math.round(track.volume * 127),
        0,
        176 + ch,
        10,
        [47, 79, 61, 72][i],
        0,
        176 + ch,
        91,
        Math.round(s.space * 100),
      );
      const notes = [];
      if (!track.mute)
        for (let offset = 0; offset < end; offset += 32 * ppq)
          for (const e of list)
            if (e.track === i) {
              const on = offset + Math.round(e.beat * ppq);
              notes.push({
                on,
                off: Math.min(
                  end,
                  on + Math.max(1, Math.round(e.duration * ppq)),
                ),
                key: e.midi,
                v: Math.max(1, Math.round(e.velocity * 127)),
              });
            }
      const last = new Map();
      for (const n of notes) {
        const prev = last.get(n.key);
        if (prev) prev.off = Math.min(prev.off, n.on);
        last.set(n.key, n);
      }
      const messages = notes
        .filter((n) => n.off > n.on)
        .flatMap((n) => [
          [n.on, 144 + ch, n.key, n.v],
          [n.off, 128 + ch, n.key, 0],
        ]);
      messages.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let tick = 0;
      for (const [t, ...msg] of messages) {
        a.push(...vlq(t - tick), ...msg);
        tick = t;
      }
      for (const byte of chunk([...a, ...finish(end - tick)])) bytes.push(byte);
    });
    return new Blob([new Uint8Array(bytes)], { type: "audio/midi" });
  }
  window.Sound = {
    start,
    stop,
    beat,
    update,
    preview,
    wav,
    midi,
    async tap() {
      await unlock();
      return capture;
    },
  };
})();
