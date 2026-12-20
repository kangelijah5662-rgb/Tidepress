// Independent, deliberately strict SMF reader. The writer emits no running status.
const test = require("node:test"),
  assert = require("node:assert/strict");
global.window = global;
require("../score.js");
require("../song-midi.js");
const SR = 44100;
async function read(blob) {
  assert.equal(blob.type, "audio/midi");
  const b = Buffer.from(await blob.arrayBuffer());
  let p = 0;
  const take = (n) => {
    const z = b.subarray(p, p + n);
    assert.equal(z.length, n);
    p += n;
    return z;
  };
  const byte = () => take(1)[0];
  const variable = () => {
    let x = 0;
    for (let i = 0; i < 4; i++) {
      const v = byte();
      x = x * 128 + (v & 127);
      if (v < 128) return x;
    }
    throw Error("overlong VLQ");
  };
  assert.equal(take(4).toString(), "MThd");
  assert.equal(take(4).readUInt32BE(), 6);
  assert.equal(take(2).readUInt16BE(), 1);
  const count = take(2).readUInt16BE(),
    ppq = take(2).readUInt16BE();
  assert.equal(count, 8);
  assert.ok(ppq > 0 && ppq < 32768);
  const tracks = [];
  for (let i = 0; i < count; i++) {
    assert.equal(take(4).toString(), "MTrk");
    const bytes = take(4).readUInt32BE(),
      end = p + bytes,
      events = [],
      held = new Map();
    let tick = 0;
    while (p < end) {
      tick += variable();
      const status = byte();
      if (status === 255) {
        const meta = byte(),
          data = take(variable());
        if (meta === 47) {
          assert.equal(data.length, 0);
          assert.equal(p, end);
        }
        events.push({ tick, meta, data });
        continue;
      }
      const type = status >> 4,
        ch = status & 15;
      assert.ok([8, 9, 11, 12].includes(type));
      const key = byte(),
        value = type === 12 ? 0 : byte();
      assert.ok(key < 128 && value < 128);
      const e = { tick, type, ch, key, value };
      events.push(e);
      if (type === 9) {
        assert.ok(value > 0);
        assert.ok(!held.has(key));
        held.set(key, e);
      }
      if (type === 8) {
        assert.ok(held.has(key));
        const a = held.get(key);
        assert.equal(a.ch, ch);
        assert.ok(tick > a.tick);
        a.off = tick;
        held.delete(key);
      }
    }
    assert.equal(held.size, 0);
    assert.equal(events.at(-1).meta, 47);
    assert.equal(events[0].meta, 3);
    assert.equal(events[0].tick, 0);
    tracks.push(events);
  }
  assert.equal(p, b.length);
  const end = tracks[0].at(-1).tick;
  for (const t of tracks) assert.equal(t.at(-1).tick, end);
  const tempos = tracks[0].filter((e) => e.meta === 81);
  assert.equal(tempos[0].tick, 0);
  function seconds(tick) {
    let s = 0;
    for (let i = 0; i < tempos.length && tempos[i].tick < tick; i++) {
      const t = tempos[i],
        next = Math.min(tick, tempos[i + 1]?.tick ?? tick);
      assert.equal(t.data.length, 3);
      s += ((next - t.tick) * t.data.readUIntBE(0, 3)) / ppq / 1e6;
    }
    return s;
  }
  return { tracks, tempos, seconds, end };
}
const row = (bpm, repeat = 1, title = "潮 🌊") => ({
  score: { ...Score.make(title), bpm },
  repeat,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00018, a + " vs " + b);
test("decode every event, invert the tempo map and compare onset times to independent absolute seconds", async () => {
  const song = {
    title: "走到灯亮",
    fade: 3,
    rows: [row(48, 2), row(144, 1, "潮".repeat(90)), row(67, 3), row(129, 2)],
  };
  song.rows[1].score.tracks[1].mute = true;
  song.rows[2].score.tracks[2].volume = 0;
  const before = structuredClone(song);
  const { tracks, tempos, seconds, end } = await read(SongMidi.make(song));
  assert.deepEqual(song, before);
  assert.equal(tracks[0][0].data.toString(), song.title);
  const markers = tracks[0].filter((e) => e.meta === 6);
  assert.equal(markers.length, 4);
  assert.equal(tempos.length, 4);
  const expected = Array.from({ length: 7 }, () => []);
  let start = 0;
  song.rows.forEach(({ score, repeat }, i) => {
    near(seconds(markers[i].tick), start);
    assert.ok(markers[i].data.toString().endsWith(score.title));
    assert.equal(markers[i].tick, tempos[i].tick);
    assert.equal(
      tempos[i].data.readUIntBE(0, 3),
      Math.round(60000000 / score.bpm),
    );
    const len = Math.round((SR * 1920) / score.bpm) / SR;
    for (let lap = 0; lap < repeat; lap++)
      for (const e of Score.events(score)) {
        if (score.tracks[e.track].mute || !score.tracks[e.track].volume)
          continue;
        expected[e.track === 3 ? 6 : e.track + 3 * (i % 2)].push({
          time: start + lap * len + (e.beat * 60) / score.bpm,
          key: e.midi,
        });
      }
    start += len * repeat - (i === 3 ? 0 : song.fade);
  });
  near(seconds(end), start);
  expected.forEach((list, i) => {
    list.sort((a, b) => a.time - b.time || a.key - b.key);
    const actual = tracks[i + 1]
      .filter((e) => e.type === 9)
      .sort((a, b) => a.tick - b.tick || a.key - b.key);
    assert.equal(actual.length, list.length);
    actual.forEach((e, j) => {
      assert.equal(e.ch, i === 6 ? 9 : i);
      assert.equal(e.key, list[j].key);
      near(seconds(e.tick), list[j].time);
    });
  });
});
test("overlap spans a 3x tempo change, including note-offs, independent CC11 ramps and collision-safe drum retriggers", async () => {
  const old = Score;
  global.Score = { ...old };
  try {
    Score.events = (s) =>
      s.bpm === 48
        ? [
            { track: 0, midi: 60, velocity: 0.8, beat: 28, duration: 4 },
            { track: 3, midi: 36, velocity: 0.9, beat: 30, duration: 1 },
          ]
        : [
            { track: 0, midi: 60, velocity: 0.8, beat: 0, duration: 6 },
            { track: 3, midi: 36, velocity: 0.9, beat: 0, duration: 1 },
            { track: 3, midi: 36, velocity: 0.9, beat: 0.25, duration: 1 },
          ];
    const { tracks, seconds } = await read(
      SongMidi.make({ fade: 2.5, rows: [row(48), row(144)] }),
    );
    const a = tracks[1].find((e) => e.type === 9),
      b = tracks[4].find((e) => e.type === 9);
    near(seconds(a.tick), 35);
    near(seconds(a.off), 40);
    near(seconds(b.tick), 37.5);
    near(seconds(b.off), 40);
    const hits = tracks[7].filter((e) => e.type === 9);
    assert.equal(hits.length, 2);
    assert.equal(hits[0].off, hits[1].tick);
    for (const i of [1, 4]) {
      const cc = tracks[i].filter((e) => e.type === 11 && e.key === 11);
      assert.equal(cc[0].value, 0);
      assert.equal(cc.at(-1).value, 0);
      assert.ok(cc.some((e) => e.value === 127));
      assert.ok(
        cc.some(
          (e) =>
            Math.abs(seconds(e.tick) - 38.75) < 0.025 &&
            Math.abs(e.value - 90) <= 2,
        ),
      );
    }
  } finally {
    global.Score = old;
  }
});
test("all-muted direct cuts remain valid, including the longest supported timeline", async () => {
  const rows = Array.from({ length: 9 }, () => row(48));
  rows.forEach((r) => r.score.tracks.forEach((t) => (t.mute = true)));
  const { tracks, end, seconds } = await read(SongMidi.make({ fade: 0, rows }));
  near(seconds(end), 360);
  assert.ok(tracks.flat().every((e) => e.type !== 9));
  assert.throws(() => SongMidi.make({ fade: 0, rows: [...rows, row(144)] }));
  assert.throws(() => SongMidi.make({ fade: 0, rows: [] }));
  assert.throws(() => SongMidi.make({ fade: NaN, rows }));
});
test("sixteen short sections alternate banks without accumulating clock drift", async () => {
  const rows = Array.from({ length: 16 }, (_, i) => row(113 + i));
  const { tracks, seconds, end } = await read(SongMidi.make({ fade: 4, rows }));
  near(
    seconds(end),
    rows.reduce((s, r) => s + Math.round((SR * 1920) / r.score.bpm) / SR, 0) -
      60,
  );
  assert.equal(tracks[0].filter((e) => e.meta === 6).length, 16);
});
