// The moving strip shows the same projection as tools/island.py.
window.Atlas = (() => {
  const xs = Density.map((d) => d[0]),
    ys = Density.map((d) => d[1]),
    lo = Math.min(...xs),
    hi = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  function draw(c, angle, beat) {
    const g = c.getContext("2d"),
      w = c.width,
      h = c.height,
      k = Math.min((w - 96) / (hi - lo), (h - 66) / (bottom - top)),
      a = (angle * Math.PI) / 180,
      dx = Math.sin(a),
      dy = -Math.cos(a);
    const points = Density.map(([x, y, n]) => [
      (x - (lo + hi) / 2) * k,
      (y - (top + bottom) / 2) * k,
      n,
    ]);
    const u = points.map(([x, y]) => x * dx + y * dy),
      start = Math.min(...u),
      step = (Math.max(...u) - start) / 32,
      i = Math.floor(beat) % 32;
    g.fillStyle = "#e9e7d7";
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.save();
    g.rotate(a - Math.PI / 2);
    g.fillStyle = "#d0442028";
    g.fillRect(start + i * step, -w, step, 2 * w);
    g.fillStyle = "#ba4125";
    g.fillRect(start + beat * step, -w, 2, 2 * w);
    g.restore();
    points.forEach(([x, y, n], j) => {
      g.fillStyle =
        Math.floor((u[j] - start) / step) === i ? "#bf3923" : "#174840";
      g.globalAlpha = Math.min(1, 0.42 + n * 0.09);
      g.fillRect(x - k / 2, y - k / 2, k * 0.88, k * 0.88);
    });
    g.restore();
    g.fillStyle = "#193933";
    g.font = "bold 22px sans-serif";
    g.fillText("北 ↑", 24, 40);
    g.font = "20px monospace";
    g.fillText(String(i + 1).padStart(2, "0") + " / 32", w - 118, h - 20);
  }
  return { draw };
})();
