// 潮刻 · A score is a contour, not a list of recorded sounds.
// No clock, browser locale or mutable PRNG enters the transcription.
(function (root) {
  "use strict";
  const modes = [
    { name: "D 宫调", root: 62, steps: [0, 2, 4, 7, 9], tempo: 80 },
    { name: "A 羽调", root: 57, steps: [0, 3, 5, 7, 10], tempo: 72 },
    { name: "F 徵调", root: 65, steps: [0, 2, 5, 7, 9], tempo: 92 },
  ];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const round = (x) => Math.round(x * 10000) / 10000;
  const mod = (x, n) => ((x % n) + n) % n;
  const range = [
    [-5, 6],
    [-3, 4],
    [-1, 5],
  ];
  const level = (t, d) => (d - range[t][0]) / (range[t][1] - range[t][0]);
  function hash(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    return mix(h);
  }
  function mix(x) {
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
  }
  // Addressable variation: deleting a note cannot move the RNG for later bars.
  const roll = (s, k) => mix(s + Math.imul(k + 1, 0x9e3779b9)) / 4294967296;
  function make(input, scale = 0) {
    const title = String(input);
    const text = title.normalize("NFC").trim().replace(/\s+/gu, " ");
    const chars = Array.from(text || "潮");
    const seed = hash(text);
    if (!Number.isInteger(scale) || !modes[scale]) scale = 0;
    const r = (k) => roll(seed, k);
    const stroke = (i) => mix(chars[i % chars.length].codePointAt(0));
    const turn = (i) => (stroke(i) % 3) - 1;
    // Two-bar question. Bar three recalls it. Bars five and six climb,
    // seven revoices the question, eight lets the open tonic ring.
    const a = 1 + (stroke(0) % 2),
      b = 2 + (stroke(1) % 2);
    const c = turn(2),
      d = turn(3),
      e = turn(4);
    // Four shapes share the same landing, so the answer can enter cleanly.
    const call = [
      [0, a, b, a + c],
      [0, -1, a, b],
      [0, b, a, a + c],
      [0, a, -1, c],
    ][(seed >>> 4) & 3];
    const q = [
      call,
      [b + 1, b, d, 0],
      call,
      [b, b - 1, 0, -2],
      [a, b, b + 1, b + e],
      [5, 4 + d, b, a],
      [...call.slice(0, 3), 1 + c],
      [3, 1, 0, 0],
    ].flat();
    const f = [
      [-2, -1, 0, 0],
      [a, a, b, a],
      [0, 0, -1, -1],
      [-2, -2, 0, 0],
      [0, a, a, 2],
      [3, 3, 2, 1],
      [a, a, 0, -1],
      [0, 0, 0, 0],
    ].flat();
    const bass = [
      [0, 4, 2, 3, 4, 2, 3, 0],
      [0, 3, 4, 0, 2, 4, 3, 0],
      [0, 2, 0, 3, 4, 3, 4, 0],
    ][Math.floor(r(41) * 3)];
    const pulse = [0.32, 0.46, 0.5, 0.34, 0.72, 0.82, 0.57, 0.23];
    const tracks = [0.88, 0.66, 0.72, 0.63].map((volume) => ({
      volume,
      mute: false,
      values: [],
    }));
    for (let i = 0; i < 32; i++) {
      const bar = i >> 2,
        j = i % 4;
      const char = chars[i % chars.length];
      const breath = /[，。！？、；：,.!?;:\s]/u.test(char);
      const accent = ((stroke(i) >>> 8) % 101) / 100;
      const heights = [
        level(0, q[i]) + (accent - 0.5) * 0.065,
        level(1, f[i]) + (r(70 + i) - 0.5) * 0.108,
        level(2, bass[bar]) +
          0.05 * Math.sin(i * 1.55) +
          0.018 * (accent - 0.5),
        pulse[bar] + [0.12, -0.13, 0.03, -0.06][j] + (accent - 0.5) * 0.18,
      ];
      // A comma is an actual breath in the lead voice, not just a new seed.
      if (breath && j !== 0 && i < 30) {
        heights[1] = 0;
        heights[3] *= 0.48;
      }
      heights.forEach((v, t) =>
        tracks[t].values.push(
          v === 0 && t === 1 ? 0 : round(clamp(v, 0.045, 0.97)),
        ),
      );
    }
    return {
      title,
      seed,
      scale,
      bpm: modes[scale].tempo + 2 * (Math.floor(r(51) * 7) - 3),
      space: round(0.36 + 0.22 * r(53)),
      tracks,
    };
  }
  function degree(t, v) {
    const [lo, hi] = range[t];
    return lo + Math.round(clamp(v, 0, 1) * (hi - lo));
  }
  function note(s, t, d) {
    const m = modes[s.scale];
    const base = m.root + [0, 12, m.root === 57 ? -12 : -24][t];
    return base + 12 * Math.floor(d / 5) + m.steps[mod(d, 5)];
  }
  function drum(i, v) {
    if (i % 4 === 0) return 36;
    if (i % 4 === 2) return v > 0.64 ? 45 : 37;
    return v > 0.76 ? 37 : 42;
  }
  function pitch(s, t, i) {
    i = mod(Math.floor(i), 32);
    const v = s.tracks[t].values[i];
    return t === 3 ? drum(i, v) : note(s, t, degree(t, v));
  }
  function events(s) {
    const out = [];
    const r = (k) => roll(s.seed, k + 240);
    const value = (t, i) => s.tracks[t].values[i] || 0;
    function add(track, beat, duration, midi, velocity) {
      const length = Math.min(duration, 32 - beat);
      if (length > 0)
        out.push({
          track,
          beat: round(beat),
          duration: round(length),
          midi,
          velocity: round(clamp(velocity, 0.24, 0.93)),
        });
    }
    // A tied phrase stops at an erased cell. Short grace notes borrow time
    // from their parent cell, so re-rendering a loop never needs a pickup.
    function span(t, i, n) {
      for (let k = 1; k < n; k++) if (!value(t, i + k)) return k;
      return Math.min(n, 32 - i);
    }
    const answers = [
      [4, 6, 8, 12, 14, 17, 19, 20, 22, 24, 26, 28],
      [3, 5, 7, 10, 12, 15, 17, 20, 22, 25, 27, 28],
    ][s.seed & 1];
    const plucks = [
      [
        0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 22,
        23, 24, 25, 26, 28, 29, 30,
      ],
      [
        0, 1, 2, 4, 5, 7, 8, 9, 10, 12, 13, 15, 16, 17, 18, 19, 20, 21, 23, 24,
        25, 26, 28, 29, 30,
      ],
    ][(s.seed >>> 1) & 1];
    for (let t = 0; t < 3; t++) {
      const attacks = [];
      for (let i = 0; i < 32; i++) {
        if (!value(t, i)) continue;
        const delta = Math.abs(value(t, i) - value(t, i - 1));
        const written =
          t === 0
            ? plucks.includes(i)
            : t === 1
              ? answers.includes(i)
              : i % 4 === 0;
        const lift = !value(t, i - 1) && (i !== 0 || t !== 1 || !value(t, 31));
        const edge =
          i > 0 &&
          (t === 2
            ? pitch(s, t, i) !== pitch(s, t, i - 1)
            : delta > [0.28, 0.26][t]);
        if (written || lift || edge) attacks.push(i);
      }
      // A single sustained contour crossing the seam must still sound.
      if (!attacks.length && value(t, 0)) attacks.push(0);
      attacks.forEach((i, k) => {
        const v = value(t, i),
          d = degree(t, v),
          p = note(s, t, d);
        const gap = span(t, i, (attacks[k + 1] ?? 32) - i);
        const accent = i % 4 === 0 ? 0.1 : 0;
        const vel = 0.53 + accent + 0.13 * v + 0.09 * r(32 * t + i);
        if (t === 2) {
          add(t, i, Math.min(5, gap * 0.97), p, vel);
        } else if (t === 1) {
          const grace = gap >= 2 && i !== 28 && r(123 + i) < 0.28 ? 0.105 : 0;
          if (grace) add(t, i, grace, note(s, t, d - 1), 0.37);
          add(
            t,
            i + grace,
            Math.min(3.75, gap * (i === 28 ? 0.82 : 0.9)) - grace,
            p,
            vel - 0.055,
          );
        } else {
          const delay = i % 4 === 0 ? 0 : 0.016 + r(190 + i) * 0.044;
          const echo =
            i < 28 &&
            (i === 2 ||
              i === 10 ||
              r(330 + i) < (i >= 16 && i < 24 ? 0.44 : 0.16));
          const next = degree(t, value(t, i + 1) || v);
          add(
            t,
            i + delay,
            Math.min(3, gap - delay, echo ? 0.65 : 1.85),
            p,
            vel + 0.065,
          );
          if (echo) {
            const step =
              next > d ? 1 : next < d ? -1 : r(441 + i) < 0.5 ? 1 : -1;
            add(
              t,
              i + 0.55,
              Math.min(gap - 0.55, 0.76),
              note(s, t, d + step),
              vel * 0.69,
            );
          }
          if (i % 8 === 0 || i === 30)
            add(t, i + 0.034, Math.min(2, gap - 0.034), p - 12, vel * 0.51);
        }
      });
    }
    for (let i = 0; i < 32; i++) {
      const v = value(3, i);
      if (!v) continue;
      const p = drum(i, v),
        strength = 0.34 + 0.46 * v;
      if (i % 4 === 0 || v >= 0.32 || (!value(3, i - 1) && !value(3, i + 1)))
        add(3, i + (i % 2 ? 0.026 : 0), p === 36 ? 0.68 : 0.23, p, strength);
      if (v >= 0.49) add(3, i + 0.54, 0.14, 42, strength * 0.64);
      if (v >= 0.73)
        add(3, i + 0.78, 0.13, i % 4 === 3 ? 45 : 42, strength * 0.49);
      if (v >= 0.9) add(3, i + 0.25, 0.12, 37, strength * 0.57);
      if (i === 16 && v > 0.56) add(3, i, 1, 49, 0.34);
    }
    return out.sort(
      (a, b) => a.beat - b.beat || a.track - b.track || a.midi - b.midi,
    );
  }
  root.Score = Object.freeze({
    make,
    events,
    pitch,
    scales: Object.freeze(modes.map((m) => m.name)),
  });
})(typeof window === "undefined" ? globalThis : window);
