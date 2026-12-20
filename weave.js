// A visible score woven into the bottom of a print. Each 13-bit SECDED
// codeword is dispersed across the fabric so nearby defects hit different
// words. All musical numbers round-trip as IEEE 754 doubles.
window.Weave = (() => {
  const cols = 352,
    rows = 60,
    cell = 6,
    left = 144,
    top = 1180,
    capacity = ((cols * rows) / 13) | 0;
  const dataBits = [3, 5, 6, 7, 9, 10, 11, 12];
  const error = () => Error("未读到完整织谱。请保留四边，使用更清晰的原图。");
  function crc(bytes) {
    let n = -1;
    for (const b of bytes) {
      n ^= b;
      for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    return ~n >>> 0;
  }
  function encode(s) {
    const buf = new Uint8Array(capacity),
      v = new DataView(buf.buffer),
      title = new TextEncoder().encode(s.title);
    let i = 0;
    function byte(x) {
      buf[i++] = x;
    }
    function number(x) {
      v.setFloat64(i, x);
      i += 8;
    }
    [
      84,
      80,
      87,
      s.ink ? (s.route ? 4 : 3) : s.route ? 2 : 1,
      s.bpm,
      s.scale,
      s.angle / 5,
    ].forEach(byte);
    v.setUint32(i, s.seed);
    i += 4;
    number(s.blend);
    number(s.space);
    v.setUint16(i, title.length);
    i += 2;
    buf.set(title, i);
    i += title.length;
    for (const t of s.tracks) {
      byte(+t.mute);
      number(t.volume);
      t.values.forEach(number);
    }
    if (s.ink) byte(s.ink);
    if (s.route)
      for (const n of s.route) {
        v.setUint16(i, n);
        i += 2;
      }
    v.setUint32(i, crc(buf.subarray(0, i)));
    return buf;
  }
  function decode(buf) {
    const v = new DataView(buf.buffer);
    let i = 0;
    const byte = () => buf[i++],
      number = () => {
        i += 8;
        return v.getFloat64(i - 8);
      };
    if (
      ![0x54505701, 0x54505702, 0x54505703, 0x54505704].includes(v.getUint32(0))
    )
      throw error();
    i = 4;
    const bpm = byte(),
      scale = byte(),
      angle = 5 * byte(),
      seed = v.getUint32(i);
    i += 4;
    const blend = number(),
      space = number(),
      len = v.getUint16(i);
    i += 2;
    if (len > 288) throw error();
    const title = new TextDecoder().decode(buf.slice(i, i + len));
    i += len;
    const tracks = Array.from({ length: 4 }, () =>
      (() => {
        const mute = !!byte(),
          volume = number();
        return { volume, mute, values: Array.from({ length: 32 }, number) };
      })(),
    );
    const ink = buf[3] >= 3 ? byte() : undefined;
    const route =
      buf[3] % 2 === 0
        ? Array.from({ length: 64 }, () => {
            i += 2;
            return v.getUint16(i - 2);
          })
        : undefined;
    if (crc(buf.subarray(0, i)) !== v.getUint32(i)) throw error();
    return Card.parse(
      Card.pack({
        title,
        seed,
        scale,
        bpm,
        angle,
        blend,
        space,
        tracks,
        route,
        ink,
      }),
    );
  }
  function protect(b) {
    let word = 0,
      parity = 0;
    dataBits.forEach((pos, i) => {
      if ((b >> i) & 1) {
        word |= 1 << (pos - 1);
        parity ^= pos;
      }
    });
    for (const pos of [1, 2, 4, 8]) if (parity & pos) word |= 1 << (pos - 1);
    let odd = 0;
    for (let j = 0; j < 12; j++) odd ^= (word >> j) & 1;
    return word | (odd << 12);
  }
  function correct(word) {
    let parity = 0,
      odd = 0;
    for (let j = 0; j < 13; j++)
      if ((word >> j) & 1) {
        if (j < 12) parity ^= j + 1;
        odd ^= 1;
      }
    if (parity && odd && parity <= 12) word ^= 1 << (parity - 1);
    return dataBits.reduce(
      (b, pos, i) => b | (((word >> (pos - 1)) & 1) << i),
      0,
    );
  }
  // Odd modular stride permutes adjacent payload bits. A woven diamond mask
  // gives the paper a recognizable textile pattern even in unused cells.
  const slot = (i) => (i * 7919 + 113) % (cols * rows);
  function mask(x, y) {
    return (Math.abs((x % 16) - 8) + Math.abs((y % 16) - 8)) % 8 < 4 ? 1 : 0;
  }
  function paint(g, s) {
    g.fillStyle = "#f8f2df";
    g.fillRect(0, 0, 2400, 1600);
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 920;
    Art.draw(c, s, -1, -1);
    g.drawImage(c, 0, 0);
    g.fillStyle = "#163d39";
    g.font = 'bold 78px "Songti SC",serif';
    g.fillText(s.title, left, 1044, 1600);
    g.font = "30px monospace";
    g.fillText(
      "小岞岛   /   " +
        s.angle +
        "°   ·   " +
        s.bpm +
        " BPM   ·   " +
        Score.scales[s.scale],
      left,
      1113,
    );
    g.textAlign = "right";
    g.fillStyle = "#aa3924";
    g.font = "bold 48px serif";
    g.fillText("潮 刻   织 谱", 2256, 1037);
    g.font = "27px monospace";
    g.fillText("TIDEPRESS    /    WOVEN SCORE    01", 2256, 1113);
    const bits = new Uint8Array(cols * rows);
    encode(s).forEach((b, j) => {
      const word = protect(b);
      for (let k = 0; k < 13; k++) bits[slot(j * 13 + k)] = (word >> k) & 1;
    });
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (!(bits[y * cols + x] ^ mask(x, y))) continue;
        g.fillStyle =
          y < 3 || y >= rows - 3 || y === 8 || y === 51
            ? "#9b321e"
            : y < 30
              ? "#185551"
              : "#163b45";
        g.fillRect(left + x * cell, top + y * cell, cell, cell);
      }
    for (const x of [82, 2290])
      for (let y = top + 12; y < 1540; y += 42) {
        g.fillStyle = "#ab3924";
        g.beginPath();
        g.moveTo(x, y - 13);
        g.lineTo(x + 13, y);
        g.lineTo(x, y + 13);
        g.lineTo(x - 13, y);
        g.fill();
      }
  }
  async function png(s) {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 1600;
    paint(c.getContext("2d"), s);
    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(error()))),
    );
  }
  async function read(file) {
    const img = await createImageBitmap(file);
    try {
      if (Math.abs(img.width / img.height - 1.5) > 0.012 || img.width < 720)
        throw error();
      const c = document.createElement("canvas");
      c.width = 2400;
      c.height = 1600;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, c.width, c.height);
      const data = g.getImageData(left, top, cols * cell, rows * cell).data,
        buf = new Uint8Array(capacity);
      for (let j = 0; j < capacity; j++) {
        let word = 0;
        for (let k = 0; k < 13; k++) {
          const n = slot(j * 13 + k),
            x = n % cols,
            y = Math.floor(n / cols);
          let light = 0;
          for (let dy = 2; dy < 4; dy++)
            for (let dx = 2; dx < 4; dx++) {
              const p = ((y * cell + dy) * cols * cell + x * cell + dx) * 4;
              light += data[p] + 2 * data[p + 1] + data[p + 2];
            }
          word |= ((light < 155 * 16 ? 1 : 0) ^ mask(x, y)) << k;
        }
        buf[j] = correct(word);
      }
      return decode(buf);
    } finally {
      img.close();
    }
  }
  return { png, read };
})();
