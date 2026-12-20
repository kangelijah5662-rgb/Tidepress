// Store PCM files uncompressed in a standard ZIP32 archive.
window.Stems = async function (s, progress) {
  const blocks = [],
    directory = [],
    enc = new TextEncoder();
  let offset = 0;
  async function add(name, blob) {
    const data = new Uint8Array(await blob.arrayBuffer()),
      label = enc.encode(name);
    let crc = -1;
    for (const b of data) {
      crc ^= b;
      for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const header = new Uint8Array(30 + label.length),
      h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 2048, true);
    h.setUint16(12, 33, true);
    h.setUint32(14, ~crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, label.length, true);
    header.set(label, 30);
    const entry = new Uint8Array(46 + label.length),
      v = new DataView(entry.buffer);
    v.setUint32(0, 0x02014b50, true);
    v.setUint16(4, 20, true);
    entry.set(header.slice(4, 30), 6);
    v.setUint32(42, offset, true);
    entry.set(label, 46);
    directory.push(entry);
    blocks.push(header, data);
    offset += header.length + data.length;
  }
  for (const [i, name] of ["qin", "dizi", "strings", "drums"].entries()) {
    progress(i + 1);
    const part = structuredClone(s);
    part.tracks.forEach((t, j) => (t.mute = i !== j));
    await add(name + ".wav", await Sound.wav(part));
  }
  await add("score.mid", Sound.midi(s));
  await add("score.json", new Blob([Card.pack(s)]));
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  for (const p of [8, 10]) end.setUint16(p, directory.length, true);
  end.setUint32(
    12,
    directory.reduce((n, b) => n + b.length, 0),
    true,
  );
  end.setUint32(16, offset, true);
  return new Blob([...blocks, ...directory, end.buffer], {
    type: "application/zip",
  });
};
