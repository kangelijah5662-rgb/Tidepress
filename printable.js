// An eight-bar part per A4 sheet. Each beat has two readings: a compact
// attack label for rehearsal, and a continuous strip cut at exact event times.
window.Printable = (() => {
  "use strict";
  const names = ["古琴", "竹笛", "低弦", "潮鼓"];
  const drums = { 36: "低", 37: "边", 42: "沙", 45: "桶", 49: "镲" };
  const notes = [
    "C",
    "C♯",
    "D",
    "D♯",
    "E",
    "F",
    "F♯",
    "G",
    "G♯",
    "A",
    "B♭",
    "B",
  ];
  const pitch = (e) =>
    e.track === 3
      ? drums[e.midi]
      : notes[e.midi % 12] + (Math.floor(e.midi / 12) - 1);
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const pad = (n) => String(n).padStart(2, "0");
  const dec = (x) => String(+x.toFixed(4));
  const seal =
    '<svg width="34" height="34" viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="6" fill="#ad3924"/><circle cx="29" cy="12" r="5" fill="white"/><path d="M6 23Q12 14 21 21T38 23M6 29Q12 20 21 27T38 29M6 35Q12 26 21 33T38 35" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const style = `
    *{box-sizing:border-box}body{margin:0;color:#18373a;background:#deded6;font:10pt/1.45 "PingFang SC","Microsoft YaHei",sans-serif}
    button{font:inherit;color:inherit;cursor:pointer}button:focus-visible{outline:2px solid #ad3924;outline-offset:-2px}
    nav{display:flex;align-items:center;gap:1em;padding:12px 18px;max-width:210mm;margin:auto}
    nav button,dialog button{border:0;background:#18373a;color:white;padding:9px 18px;border-radius:6px;white-space:nowrap}
    article{width:210mm;height:296mm;padding:12mm 14mm;margin:0 auto 6mm;background:#fffefa;display:flex;flex-direction:column;break-after:page}
    article:last-of-type{break-after:auto}header,footer,.meta,.brand{display:flex;align-items:center;gap:3mm}
    header{border-bottom:1.4pt solid;padding-bottom:3mm}
    .brand{flex:none;font-family:"Songti SC",serif;font-size:15pt;font-weight:bold;letter-spacing:.12em}
    .book,.next{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .book{margin-left:auto;text-align:right}.num{white-space:nowrap;font:10pt ui-monospace,monospace;color:#a53420}
    h1{font:700 24pt/1.18 "Songti SC","STSong","Noto Serif CJK SC",serif;margin:0;overflow-wrap:anywhere}
    .title{height:18mm;display:flex;align-items:center}
    .medium{font-size:15pt}.long{font-size:10.6pt}
    .meta{justify-content:space-between;padding:1mm 0 3mm}.meta b{color:#a53420}
    .systems{display:grid;gap:4mm}
    section{display:grid;grid-template-columns:17mm repeat(8,minmax(0,1fr));grid-template-rows:6.5mm repeat(4,9.8mm);border-bottom:1pt solid}
    section>*{min-width:0}
    .bar,.count{display:flex;align-items:center;justify-content:center;font:9pt ui-monospace,monospace;background:#f2efe6}
    .bar{color:#a53420;font-weight:bold;border-left:1.1pt solid #18373a}
    .voice{display:flex;align-items:center;gap:1mm;font-weight:600;border-top:.5pt solid #acb8b4}
    .voice small{font-size:7pt;font-weight:400}
    .beat{position:relative;border:0;border-top:.5pt solid #acb8b4;border-left:.45pt solid #c6cdca;background:transparent;padding:0;font:600 10.5pt/1.06 "Helvetica Neue","PingFang SC",sans-serif}
    .beat.down{border-left:1.1pt solid}.beat:last-child{border-right:0}
    .beat:hover{background:#f9ecd8}.beat.off{color:#646967}
    .slot{position:absolute;top:0;height:7.2mm;display:flex;align-items:center;justify-content:center;flex-direction:column}
    .slot span+span{font-size:9pt}.rest{color:#657370;font-weight:400}.drum{font-size:9pt}
    .strip{position:absolute;left:0;bottom:.3mm;width:100%;height:2.15mm}
    aside{margin-top:auto;padding:3mm 0 2mm;border-top:1pt solid;font-size:9pt}
    aside p{margin:0 0 1.1mm}aside b{color:#983623;margin-right:2mm}
    footer{border-top:.6pt solid #899b92;padding-top:2.3mm;font-size:9pt;justify-content:space-between}
    footer strong{flex:none}dialog{max-width:min(34em,94vw);border:1px solid #18373a;border-radius:9px;padding:22px}
    dialog::backdrop{background:#122a3266}dialog p{white-space:pre-line;line-height:1.9}
    @page{size:A4 portrait;margin:0}
    @media print{html,body{background:white}nav,dialog{display:none!important}article{margin:0;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}.beat{background:none}}
  `;

  function cell(events, t, i, off) {
    const active = events.filter(
      (e) => e.beat < i + 1 && e.beat + e.duration > i + 1e-7,
    );
    const attacks = active.filter((e) => e.beat >= i);
    const slots = Array.from({ length: t === 3 ? 4 : 2 }, () => []);
    for (const e of attacks)
      slots[Math.floor((e.beat - i) * slots.length)].push(e);
    // Stack near-simultaneous attacks in time order. The strokes beneath the
    // labels preserve offsets such as the flute's 0.105-beat pickup.
    let labels = slots
      .map((slot, j) =>
        slot.length
          ? '<span class="slot" style="left:' +
            (100 * j) / slots.length +
            "%;width:" +
            100 / slots.length +
            '%">' +
            slot.map((e) => "<span>" + pitch(e) + "</span>").join("") +
            "</span>"
          : "",
      )
      .join("");
    if (!labels)
      labels =
        '<span class="slot rest" style="left:0;width:100%">' +
        (active.length ? "—" : "0") +
        "</span>";
    const lines = active
      .map((e) => {
        const x = Math.max(0, (e.beat - i) * 100),
          end = Math.min(100, (e.beat + e.duration - i) * 100);
        const h = 3 + 4 * e.lane;
        return (
          '<path d="M' +
          dec(x) +
          " " +
          h +
          "H" +
          dec(end) +
          '" stroke-width="1.8"/>' +
          (e.beat >= i
            ? '<path d="M' +
              dec(x + 1.4) +
              " " +
              (h - 2.6) +
              'v5.2" stroke="#a53420" stroke-width="2.8"/>'
            : "")
        );
      })
      .join("");
    const info =
      names[t] +
      " · 第 " +
      (1 + Math.floor(i / 4)) +
      " 小节 · 第 " +
      (1 + (i % 4)) +
      " 拍" +
      (off ? " · 混音静音" : "");
    const detail =
      active
        .map(
          (e) =>
            pitch(e) +
            "   " +
            (e.beat < i
              ? "承前，余 " + dec(e.beat + e.duration - i) + " 拍"
              : "拍内 +" +
                dec(e.beat - i) +
                "，长 " +
                dec(e.duration) +
                " 拍") +
            "，力度 " +
            Math.round(e.velocity * 100) +
            "%",
        )
        .join("\n") || "整拍休止";
    return (
      '<button class="beat' +
      (i % 4 ? "" : " down") +
      (off ? " off" : "") +
      (t === 3 ? " drum" : "") +
      '" data-count="' +
      attacks.length +
      '" data-head="' +
      info +
      '" data-info="' +
      esc(detail) +
      '" aria-label="' +
      esc(info + "，" + detail) +
      '">' +
      labels +
      '<svg class="strip" aria-hidden="true" viewBox="0 0 100 12" preserveAspectRatio="none" stroke="currentColor" fill="none">' +
      lines +
      "</svg></button>"
    );
  }
  function part(song, row, index) {
    const s = row.score,
      events = Score.events(s);
    const tracks = names.map((_, t) => {
      const ends = [];
      return events
        .filter((e) => e.track === t)
        .map((e) => {
          let lane = ends.findIndex((end) => end <= e.beat + 1e-7);
          if (lane < 0) lane = ends.length;
          ends[lane] = e.beat + e.duration;
          return { ...e, lane };
        });
    });
    const systems = [0, 8, 16, 24]
      .map((start) => {
        let html = '<section><span class="count">小节</span>';
        for (let j = 0; j < 8; j++)
          html +=
            j % 4
              ? '<span class="count">' + ((j % 4) + 1) + "</span>"
              : '<span class="bar">' + pad(1 + (start + j) / 4) + " · 1</span>";
        tracks.forEach((list, t) => {
          const off = s.tracks[t].mute || !s.tracks[t].volume;
          html +=
            '<span class="voice">' +
            names[t] +
            (off ? "<small>静</small>" : "") +
            "</span>";
          for (let j = 0; j < 8; j++) html += cell(list, t, start + j, off);
        });
        return html + "</section>";
      })
      .join("");
    const next = song.rows[index + 1],
      length = Array.from(s.title).length;
    return (
      '<article><header><div class="brand">' +
      seal +
      '潮刻</div><span>合奏排练谱</span><span class="book">' +
      esc(song.title) +
      '</span><span class="num">' +
      pad(index + 1) +
      " / " +
      pad(song.rows.length) +
      "</span></header>" +
      '<div class="title"><h1 class="' +
      (length > 54 ? "long" : length > 18 ? "medium" : "") +
      '">' +
      esc(s.title) +
      "</h1></div>" +
      '<div class="meta"><span>第 ' +
      (index + 1) +
      " 段　·　8 小节</span><span>4/4　每分钟 " +
      s.bpm +
      " 拍</span><span>" +
      Score.scales[s.scale] +
      "</span><b>本页共奏 " +
      row.repeat +
      " 遍</b></div>" +
      '<div class="systems">' +
      systems +
      "</div>" +
      "<aside><p><b>读谱</b>每格一拍，音名表示起音，C4 为中央 C。0 为整拍休止，— 为承前延音。标「静」的声部保留谱面，混音时无声。</p>" +
      "<p><b>节奏</b>旋律按前后半拍、鼓按四等分归格。上下叠排按起音先后读，同刻可合奏。朱色竖线标实际起音，横线按比例标谱面时长。</p>" +
      "<p><b>潮鼓</b>低 · 低鼓　 边 · 边击　 沙 · 沙声　 桶 · 桶鼓　 镲 · 镲片。音色余响和混响未标，电子版点任一格可查精确拍位。</p></aside>" +
      "<footer><strong>" +
      (next ? "末遍结束后换页" : "末遍结束后收束") +
      '</strong><span class="next">' +
      (next
        ? "下一段　" + esc(next.score.title)
        : "全曲共 " + song.rows.length + " 段") +
      "</span>" +
      (next
        ? "<strong>混音衔接重叠 " + Number(song.fade || 0) + " 秒</strong>"
        : "") +
      "</footer></article>"
    );
  }
  function make(input) {
    const song = Array.isArray(input.rows)
      ? input
      : { title: input.title, fade: 0, rows: [{ score: input, repeat: 1 }] };
    if (!song.rows.length) throw Error("请先添加一个段落，再导出排练谱。");
    const html =
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=800"><title>' +
      esc(song.title) +
      " · 潮刻排练谱</title><style>" +
      style +
      "</style></head><body>" +
      '<nav><button onclick="window.print()">打印 / 存为 PDF</button><span>每段一页，按页码顺序演奏。点击拍格查看起音与时长。打印请选择 A4 纵向，关闭浏览器页眉和页脚。</span></nav>' +
      song.rows.map((row, i) => part(song, row, i)).join("") +
      "<dialog><strong></strong><p></p><button autofocus>返回谱面</button></dialog><script>" +
      'const d=document.querySelector("dialog");document.onclick=e=>{const b=e.target.closest(".beat");if(!b)return;d.querySelector("strong").textContent=b.dataset.head;d.querySelector("p").textContent=b.dataset.info;d.showModal()};d.querySelector("button").onclick=()=>d.close();' +
      "<" +
      "/script></body></html>";
    return new Blob([html], { type: "text/html;charset=utf-8" });
  }
  return { make };
})();
