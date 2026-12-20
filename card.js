// Private, ancillary PNG chunk. The original file doubles as an editable score.
window.Card = (() => {
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  function crc(bytes) {
    let c = -1;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return ~c >>> 0;
  }
  function pack(s) {
    return JSON.stringify({ format: "Tidepress/1", score: s });
  }
  function parse(str) {
    const { format, score: s } = JSON.parse(str),
      unit = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
    if (
      format !== "Tidepress/1" ||
      !s ||
      typeof s.title !== "string" ||
      !s.title.trim() ||
      s.title.length > 96 ||
      s.seed !== s.seed >>> 0 ||
      !Number.isInteger(s.bpm) ||
      s.bpm < 48 ||
      s.bpm > 144 ||
      ![0, 1, 2].includes(s.scale) ||
      !unit(s.space) ||
      !Number.isInteger(s.angle) ||
      s.angle < 0 ||
      s.angle >= 360 ||
      s.angle % 5 ||
      !unit(s.blend) ||
      (s.ink !== undefined && ![1, 2, 3].includes(s.ink)) ||
      (s.route !== undefined &&
        (!Array.isArray(s.route) ||
          s.route.length !== 64 ||
          !s.route.every(
            (n) => Number.isInteger(n) && n >= 0 && n <= 65535,
          ))) ||
      !Array.isArray(s.tracks) ||
      s.tracks.length !== 4 ||
      !s.tracks.every(
        (t) =>
          unit(t.volume) &&
          typeof t.mute === "boolean" &&
          Array.isArray(t.values) &&
          t.values.length === 32 &&
          t.values.every(unit),
      )
    )
      throw Error("曲谱格式不兼容");
    return s;
  }
  async function png(s) {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 1080;
    Art.draw(c, s, -1, -1);
    const p = document.createElement("canvas");
    p.width = 2400;
    p.height = 1350;
    const g = p.getContext("2d");
    g.fillStyle = "#f8f2df";
    g.fillRect(0, 0, 2400, 1350);
    g.drawImage(c, 0, 0, 2400, 1080);
    g.fillStyle = "#183832";
    g.font = 'bold 82px "Songti SC",serif';
    g.fillText(s.title, 90, 1210, 1650);
    g.font = "30px monospace";
    g.fillText(
      "小岞岛   /   " +
        s.angle +
        "°   ·   " +
        s.bpm +
        " BPM   ·   " +
        Score.scales[s.scale],
      95,
      1280,
    );
    g.textAlign = "right";
    g.fillStyle = "#aa3824";
    g.font = "bold 60px serif";
    g.fillText("潮 刻", 2310, 1200);
    g.font = "27px monospace";
    g.fillText("TIDEPRESS   /   32 BEATS", 2310, 1270);
    const raw = new Uint8Array(
      await (await new Promise((r) => p.toBlob(r))).arrayBuffer(),
    );
    const data = enc.encode("tpSc" + pack(s)),
      chunk = new Uint8Array(data.length + 8),
      v = new DataView(chunk.buffer);
    v.setUint32(0, data.length - 4);
    chunk.set(data, 4);
    v.setUint32(data.length + 4, crc(data));
    return new Blob([raw.slice(0, -12), chunk, raw.slice(-12)], {
      type: "image/png",
    });
  }
  async function read(file) {
    if (file.size > 32000000) throw Error("文件超过 32 MB");
    const bytes = new Uint8Array(await file.arrayBuffer()),
      v = new DataView(bytes.buffer);
    if (bytes[0] !== 137)
      return bytes[0] === 255 || bytes[0] === 82
        ? Weave.read(file)
        : parse(dec.decode(bytes));
    for (let i = 8; i + 12 <= bytes.length;) {
      const n = v.getUint32(i),
        end = i + 8 + n;
      if (end + 4 > bytes.length) break;
      if (v.getUint32(i + 4) === 0x74705363) {
        if (n > 65536 || crc(bytes.subarray(i + 4, end)) !== v.getUint32(end))
          throw Error("明信片曲谱损坏");
        return parse(dec.decode(bytes.subarray(i + 8, end)));
      }
      i = end + 4;
    }
    return Weave.read(file);
  }
  return { pack, parse, png, read };
})();
