// Paths live in the same north-up coordinate space as the 48 m density cells.
// Quantizing the 32 resampled positions to 16 bits keeps a whole path printable.
window.Route = (() => {
  const W = 1000,
    H = 550,
    xs = Density.map((d) => d[0]),
    ys = Density.map((d) => d[1]);
  const bounds = (a) => [Math.min(...a), Math.max(...a)];
  const [l, r] = bounds(xs),
    [t, b] = bounds(ys),
    k = Math.min((W - 140) / (r - l), (H - 110) / (b - t));
  const points = Density.map(([x, y, n]) => [
    (x - (l + r) / 2) * k + W / 2,
    (y - (t + b) / 2) * k + H / 2,
    n,
  ]);
  const clamp = (x) => Math.max(0, Math.min(1, x)),
    dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const unpack = (path) =>
    Array.from({ length: 32 }, (_, i) => [
      (path[2 * i] * W) / 65535,
      (path[2 * i + 1] * H) / 65535,
    ]);
  function resample(line) {
    const lengths = [0];
    for (let i = 1; i < line.length; i++)
      lengths.push(lengths[i - 1] + dist(line[i - 1], line[i]));
    if (lengths.at(-1) < 0.001) return null;
    let j = 1;
    const path = [];
    for (let i = 0; i < 32; i++) {
      const d = (lengths.at(-1) * i) / 31;
      while (j < line.length - 1 && lengths[j] < d) j++;
      const f = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
      for (let a = 0; a < 2; a++)
        path.push(
          Math.round(
            65535 *
              clamp((line[j - 1][a] * (1 - f) + line[j][a] * f) / (a ? H : W)),
          ),
        );
    }
    return path;
  }
  function contours(path) {
    const line = unpack(path),
      values = [[], [], [], []];
    line.forEach(([x, y], i) => {
      let mass = 0,
        weighted = 0,
        nearest = Infinity;
      for (const [px, py, n] of points) {
        const d2 = (px - x) ** 2 + (py - y) ** 2;
        nearest = Math.min(nearest, d2);
        if (d2 > 16000) continue;
        const a = n * Math.exp(-d2 / 2200);
        mass += a;
        weighted += a * (py - y);
      }
      const prev = line[Math.max(0, i - 1)],
        next = line[Math.min(31, i + 1)];
      const turn =
        i && i < 31
          ? 1 -
            dist(prev, next) / (dist(prev, [x, y]) + dist([x, y], next) || 1)
          : 0;
      values[0].push(clamp(0.5 + weighted / (mass + 2) / 88));
      values[1].push(
        clamp(
          1 - y / H + (0.15 * (next[0] - prev[0])) / (dist(prev, next) || 1),
        ),
      );
      values[2].push(clamp(0.14 + (0.75 * Math.sqrt(nearest)) / 115));
      values[3].push(clamp(0.08 + (0.68 * Math.log1p(mass)) / 6 + turn * 0.7));
    });
    return values;
  }
  function background() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#e9ecdd";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#34595017";
    g.lineWidth = 1;
    for (let x = 0; x <= W; x += 50) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 0; y <= H; y += 50) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    for (const [x, y] of points) {
      g.fillStyle = "#6d9c8a0d";
      g.beginPath();
      g.arc(x, y, 21, 0, 7);
      g.fill();
    }
    for (const [x, y, n] of points) {
      g.fillStyle = "rgba(12,65,59," + Math.min(0.96, 0.42 + n * 0.085) + ")";
      g.fillRect(x - k * 0.38, y - k * 0.38, k * 0.76, k * 0.76);
    }
    g.fillStyle = "#23473f";
    g.font = "bold 22px monospace";
    g.fillText("北 ↑", 35, 48);
    g.fillText("小岞   /   建筑分布", 35, H - 29);
    const bar = (1000 * k) / 48;
    g.fillRect(W - 35 - bar, H - 39, bar, 3);
    g.fillText("1 km", W - 35 - bar, H - 50);
    return c;
  }
  const examples = [
    [
      [100, 295],
      [350, 205],
      [480, 330],
      [620, 225],
      [760, 280],
      [910, 175],
    ],
    [
      [400, 400],
      [275, 300],
      [400, 150],
      [560, 135],
      [690, 315],
      [520, 405],
      [400, 400],
    ],
  ];
  function open(api) {
    const dialog = document.createElement("dialog");
    dialog.className = "routeDialog";
    dialog.innerHTML =
      '<div class="row"><h2>画一条路来听</h2><button id="routeClose">关闭</button></div><p>深绿是建筑聚集处。按住画一条路，沿途等距取 32 拍。经过密集的街巷，鼓点会变密。远离房屋，低弦会升高。</p><canvas id="routeMap" width="1000" height="550" aria-label="小岞建筑密度，可在图上画路线，也可以使用下方预设"></canvas><div class="routeChoices"><button id="across">横穿聚落</button><button id="around">绕行一圈</button><button id="reversePath">反向走</button><button id="noPath">移除路线</button></div><p id="routeInfo" role="status"></p><div class="row"><button id="routePlay">试听路线</button><button id="routeApply" class="dark">按路线重新谱曲</button></div><button id="routeSuite" style="width:100%;border:1px solid #a7b4a6;margin-top:10px">沿路线写六段组曲《走到灯亮》</button><p>单段沿用标题、调式、速度和混音，重新生成四条浪线。可撤销。六段组曲采用独立主题与混音，会替换当前编曲，可在编曲中撤销。这里展示建筑分布，路线可以穿过任何位置。</p>';
    document.body.append(dialog);
    const $ = (id) => dialog.querySelector("#" + id),
      c = $("routeMap"),
      g = c.getContext("2d"),
      bg = background();
    let path = api.imported || api.state.route || resample(examples[0]),
      line = null,
      playing = false,
      pending = false,
      serial = 0,
      raf;
    function score() {
      const s = api.make(path);
      if (!path) return s;
      // At zero geographic influence a drawn path would be inaudible.
      return s;
    }
    function paint() {
      g.drawImage(bg, 0, 0);
      const p = line || (path ? unpack(path) : []);
      if (!p.length) return;
      g.lineJoin = g.lineCap = "round";
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineWidth = 11;
      g.strokeStyle = "#fff8de";
      g.stroke();
      g.lineWidth = 6;
      g.strokeStyle = "#b33721";
      g.stroke();
      const dot = (x, y, r, col) => {
        g.fillStyle = col;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      };
      if (!line) p.forEach(([x, y]) => dot(x, y, 3, "#fff3cd"));
      dot(...p[0], 12, "#ad3821");
      dot(...p[0], 5, "#fff3cd");
      if (playing) {
        const f = Sound.beat() % 32,
          i = Math.floor(f),
          a = p[i],
          b = p[Math.min(31, i + 1)],
          x = a[0] + (b[0] - a[0]) * (f - i),
          y = a[1] + (b[1] - a[1]) * (f - i);
        dot(x, y, 19, "#fff7ce");
        dot(x, y, 13, "#d4461b");
        raf = requestAnimationFrame(paint);
      }
    }
    function stop() {
      serial++;
      if (playing || pending) Sound.stop();
      playing = pending = false;
      cancelAnimationFrame(raf);
      $("routePlay").textContent = "试听路线";
    }
    function update(next) {
      stop();
      line = null;
      path = next;
      paint();
      $("reversePath").disabled = !path;
      $("routeInfo").textContent = path
        ? "约 " +
          (
            (unpack(path)
              .slice(1)
              .reduce((a, p, i) => a + dist(p, unpack(path)[i]), 0) *
              48) /
            k /
            1000
          ).toFixed(2) +
          " 公里　·　32 拍　·　红圈为起点"
        : "将恢复直线扫描取样";
    }
    const xy = (e) => {
      const r = c.getBoundingClientRect();
      return [
        W * clamp((e.clientX - r.left) / r.width),
        H * clamp((e.clientY - r.top) / r.height),
      ];
    };
    c.onpointerdown = (e) => {
      if (line || e.button !== 0) return;
      stop();
      c.setPointerCapture(e.pointerId);
      line = [xy(e)];
      paint();
    };
    c.onpointermove = (e) => {
      if (line && c.hasPointerCapture(e.pointerId)) {
        const p = xy(e);
        if (dist(p, line.at(-1)) > 2) line.push(p);
        paint();
      }
    };
    c.onlostpointercapture = () => {
      if (line) update(resample(line) || path);
    };
    $("across").onclick = () => update(resample(examples[0]));
    $("around").onclick = () => update(resample(examples[1]));
    $("reversePath").onclick = () =>
      update(
        Array.from({ length: 32 }, (_, i) =>
          path.slice(62 - 2 * i, 64 - 2 * i),
        ).flat(),
      );
    $("noPath").onclick = () => update(null);
    $("routePlay").onclick = async () => {
      if (playing || pending) {
        stop();
        paint();
        return;
      }
      if (!path) {
        $("routeInfo").textContent = "先画一条路线，或选择上方示例";
        return;
      }
      const id = ++serial;
      pending = true;
      try {
        await Sound.start(score());
        if (id !== serial) return;
        pending = false;
        playing = true;
        $("routePlay").textContent = "停止试听";
        paint();
      } catch (e) {
        stop();
        $("routeInfo").textContent = e.message;
      }
    };
    $("routeSuite").onclick = () => {
      if (!path) {
        $("routeInfo").textContent = "请先画一条路线";
        return;
      }
      stop();
      dialog.close();
      api.suite(path);
    };
    $("routeClose").onclick = () => dialog.close();
    $("routeApply").onclick = () => {
      stop();
      api.apply(score());
      dialog.close();
    };
    dialog.onclose = () => {
      stop();
      dialog.remove();
    };
    dialog.showModal();
    update(path);
  }
  function fromWalk(points) {
    if (
      !Array.isArray(points) ||
      points.length < 2 ||
      points.length > 4096 ||
      !points.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((n) => Number.isFinite(n) && Math.abs(n) < 10000),
      )
    )
      throw Error("漫游轨迹格式不正确");
    const line = points.map(([x, y]) => [
      clamp(((x - (l + r) / 2) * k + W / 2) / W) * W,
      clamp(((y - (t + b) / 2) * k + H / 2) / H) * H,
    ]);
    const path = resample(line);
    if (!path) throw Error("这条路线太短，请在岛上多走几步");
    return path;
  }
  return { open, contours, fromWalk, background, unpack };
})();
