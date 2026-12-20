// A Standard MIDI File has one tempo clock. At every incoming downbeat the
// conductor changes to the new tempo. Events still playing in the outgoing
// section are placed by elapsed time, including note-offs that cross the change.
window.SongMidi = (() => {
  "use strict";
  const SR = 44100,
    PPQ = 3840,
    utf8 = new TextEncoder();
  const unit = (x) => Math.max(0, Math.min(1, x));
  const byte = (x) => Math.round(127 * unit(x));
  const u32 = (x) => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255];
  function vlq(x) {
    if (!Number.isInteger(x) || x < 0 || x > 0xfffffff)
      throw Error("MIDI 时间超出范围");
    const a = [x & 127];
    while ((x >>>= 7)) a.unshift(128 | (x & 127));
    return a;
  }
  const text = (type, s) => {
    const b = utf8.encode(s);
    return [255, type, ...vlq(b.length), ...b];
  };
  function timeline(song) {
    if (
      !song?.rows?.length ||
      song.rows.length > 16 ||
      !Number.isFinite(song.fade) ||
      song.fade < 0 ||
      song.fade > 4
    )
      throw Error("请先添加有效段落");
    let end = 0;
    const rows = song.rows.map(({ score, repeat }, i) => {
      if (
        !Number.isInteger(repeat) ||
        repeat < 1 ||
        repeat > 8 ||
        !Number.isInteger(score.bpm) ||
        score.bpm < 48 ||
        score.bpm > 144
      )
        throw Error("段落速度或遍数不正确");
      // Match the WAV renderer, which rounds each 32-beat loop to a frame.
      const length = Math.round((SR * 1920) / score.bpm);
      const start = end - (i ? Math.round(SR * song.fade) : 0);
      end = start + length * repeat;
      return {
        score,
        repeat,
        us: Math.round(60000000 / score.bpm),
        start,
        end,
        length,
      };
    });
    if (end > 360 * SR) throw Error("整曲最长 6 分钟");
    // Carry the actual quantized origin forward; do not accumulate rounding
    // errors by rounding each section's duration independently.
    let tick = 0,
      frame = 0,
      us = rows[0].us;
    for (const row of rows) {
      const next =
        tick + Math.round(((row.start - frame) * 1e6 * PPQ) / (SR * us));
      frame += ((next - tick) * us * SR) / (1e6 * PPQ);
      tick = next;
      us = row.us;
      row.tick = tick;
      row.frame = frame;
    }
    const at = (f) => {
      let i = rows.length - 1;
      while (i && rows[i].start > f) i--;
      const r = rows[i];
      return r.tick + Math.round(((f - r.frame) * 1e6 * PPQ) / (SR * r.us));
    };
    return { rows, at, end: at(end) };
  }
  function track(name, ch) {
    const messages = [],
      notes = [];
    // Explicit ordering makes same-key retriggers portable across readers.
    const add = (tick, data, priority = 1) =>
      messages.push({ tick, data, priority });
    const cc = (tick, id, v) => add(tick, [176 + ch, id, v]);
    add(0, text(3, name), -2);
    function encode(end) {
      notes.sort((a, b) => a.on - b.on);
      const last = new Map();
      for (const n of notes) {
        const prev = last.get(n.key);
        if (prev?.on === n.on) {
          // The shared GM kit can receive the same hit from both banks.
          prev.velocity = Math.min(
            127,
            Math.round(Math.hypot(prev.velocity, n.velocity)),
          );
          prev.off = Math.max(prev.off, n.off);
          n.off = n.on;
          continue;
        }
        if (prev) prev.off = Math.min(prev.off, n.on);
        last.set(n.key, n);
      }
      for (const n of notes) {
        if (n.off <= n.on) continue;
        add(n.on, [144 + ch, n.key, n.velocity], 2);
        add(n.off, [128 + ch, n.key, 0], 0);
      }
      add(end, [255, 47, 0], 3);
      messages.sort((a, b) => a.tick - b.tick || a.priority - b.priority);
      const data = [];
      let prev = 0;
      for (const m of messages) {
        data.push(...vlq(m.tick - prev), ...m.data);
        prev = m.tick;
      }
      return new Uint8Array([77, 84, 114, 107, ...u32(data.length), ...data]);
    }
    return { add, cc, notes, encode, ch };
  }
  function make(song) {
    const { rows, at, end } = timeline(song);
    const conductor = track(song.title || "Tidepress", null);
    conductor.add(0, [255, 88, 4, 4, 2, 24, 8]);
    const banks = ["A", "B"].map((bank, i) =>
      ["Guqin", "Dizi", "Strings"].map((name, j) => {
        const tr = track(name + " " + bank, i * 3 + j);
        tr.add(0, [192 + tr.ch, [107, 73, 48][j]]);
        tr.cc(0, 10, [47, 79, 61][j]);
        return tr;
      }),
    );
    const drum = track("Tide drums", 9);
    drum.cc(0, 7, 127);
    drum.cc(0, 10, 72);
    drum.cc(0, 11, 127);
    rows.forEach(
      ({ score, repeat, us, start, length, end: finish, tick }, i) => {
        conductor.add(tick, [255, 81, 3, ...u32(us).slice(1)]);
        conductor.add(
          tick,
          text(6, String(i + 1).padStart(2, "0") + " · " + score.title),
        );
        const bank = banks[i % 2],
          ramp = Math.round((song.fade || 0.005) * SR);
        const attack = i ? ramp : Math.round(0.025 * SR),
          release = i === rows.length - 1 ? SR : ramp;
        const gain = (f) =>
          Math.sin((Math.PI / 2) * unit((f - start) / attack)) *
          Math.sin((Math.PI / 2) * unit((finish - f) / release));
        for (const [j, tr] of bank.entries()) {
          const voice = score.tracks[j];
          tr.cc(tick, 7, voice.mute ? 0 : byte(voice.volume));
          tr.cc(tick, 91, byte(score.space));
          // At most 20 ms between samples, with finer steps for short tapers.
          let prev = -1;
          for (const [a, b] of [
            [start, start + attack],
            [finish - release, finish],
          ]) {
            const count = Math.max(5, Math.ceil((b - a) / (0.02 * SR)));
            for (let k = 0; k <= count; k++) {
              const f = a + ((b - a) * k) / count,
                v = byte(gain(f));
              if (v !== prev) tr.cc(at(f), 11, v);
              prev = v;
            }
          }
        }
        const events = Score.events(score);
        for (let lap = 0; lap < repeat; lap++)
          for (const e of events) {
            const voice = score.tracks[e.track];
            if (voice.mute || !voice.volume) continue;
            const f = start + lap * length + (e.beat * 60 * SR) / score.bpm;
            const on = at(f),
              off = Math.min(
                at(finish),
                Math.max(on + 1, at(f + (e.duration * 60 * SR) / score.bpm)),
              );
            const percussion = e.track === 3;
            // One GM drum channel cannot carry two simultaneous expression curves.
            // Sample the envelope just inside the hit to keep the first drum audible.
            const v = percussion
              ? e.velocity *
                voice.volume *
                gain(f + Math.min(0.055 * SR, (finish - f) / 2))
              : e.velocity;
            const tr = percussion ? drum : bank[e.track];
            tr.notes.push({
              on,
              off,
              key: e.midi,
              velocity: Math.max(1, byte(v)),
            });
          }
      },
    );
    const tracks = [conductor, ...banks.flat(), drum];
    const header = new Uint8Array([
      77,
      84,
      104,
      100,
      0,
      0,
      0,
      6,
      0,
      1,
      0,
      tracks.length,
      PPQ >> 8,
      PPQ & 255,
    ]);
    return new Blob([header, ...tracks.map((tr) => tr.encode(end))], {
      type: "audio/midi",
    });
  }
  return { make };
})();
