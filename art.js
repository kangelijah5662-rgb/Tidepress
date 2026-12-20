// Tide Press · four blocks of ink. All distances below use a 480-unit paper height.
window.Art = (() => {
  "use strict";
  const { sin, cos, PI, abs, floor, min, max, sqrt } = Math,
    TAU = 2 * PI,
    H = 480;
  const clamp = (t) => max(0, min(1, t)),
    mix = (a, b, t) => a + (b - a) * t;
  const y = (i, v) => 0.447 + 0.153 * i + (0.5 - v) * 0.143;
  const value = (i, x, h) => clamp(0.5 + (0.447 + 0.153 * i - h) / 0.143);
  const cache = new WeakMap();
  function random(s) {
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function sheet(w, h) {
    let a = document.createElement("canvas");
    a.width = w;
    a.height = h;
    return a;
  }
  function pen(c) {
    return {
      dot(x, y, r, color, ry = r) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, r, ry, 0, 0, TAU);
        c.fill();
      },
      poly(p, color) {
        c.fillStyle = color;
        c.beginPath();
        for (const [x, y] of p) c.lineTo(x, y);
        c.closePath();
        c.fill();
      },
      line(p, color, w = 1) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        for (const [x, y] of p) c.lineTo(x, y);
        c.stroke();
      },
      grad(y0, y1, ...stops) {
        let g = c.createLinearGradient(0, y0, 0, y1);
        stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
        return g;
      },
    };
  }
  // A repeatable, irregular horizon. Octaves give cliffs both a silhouette and a chipped edge.
  function hash(i, s) {
    let a = Math.imul(i ^ s, 1597334677);
    a = Math.imul(a ^ (a >>> 16), 2246822519);
    return ((a ^ (a >>> 13)) >>> 0) / 4294967296;
  }
  function noise(x, s) {
    const i = floor(x);
    return mix(hash(i, s), hash(i + 1, s), x - i) - 0.5;
  }
  function land(c, W, seed, knots, ink, light, trees) {
    const r = random(seed),
      { line, poly, dot } = pen(c),
      profile = [],
      base = 166;
    let j = 1;
    for (let x = 0; x <= Math.ceil(W); x++) {
      const t = x / W;
      while (j < knots.length - 1 && t > knots[j][0]) j++;
      const [a, A] = knots[j - 1],
        [b, B] = knots[j],
        h = mix(A, B, (t - a) / (b - a));
      const edge =
        19 * noise(x / 28, seed) +
        10 * noise(x / 9, seed + 1) +
        6 * noise(x / 3, seed + 2) +
        3 * r();
      profile.push(
        base -
          (h + edge * clamp(h / 18)) *
            (0.09 + 0.91 * clamp((t - 0.35) / 0.085)),
      );
    }
    poly([[0, base], ...profile.map((v, x) => [x, v]), [W, base]], ink);
    for (let x = 1; x < W; x++) {
      let top = profile[x],
        h = base - top;
      if (h < 2) continue;
      const lit = profile[max(0, x - 4)] < top;
      if (r() < (lit ? 0.78 : 0.14)) {
        let l = h * (0.08 + 0.89 * r()),
          dx = l * (0.3 + 0.45 * r()),
          u = x + r() * 2;
        poly(
          [
            [u, top],
            [u + dx * 0.6, top + l * 0.38],
            [u + dx, top + l],
            [u + dx * 0.55 - 1, top + l * 0.41],
          ],
          light,
        );
      }
      for (let k = 0; k < h / 6; k++) {
        let z = r() * h;
        line(
          [
            [x, top + z],
            [x + 2 * r(), min(base, top + z + 4 * r())],
          ],
          r() < 0.5 ? light : "#15313832",
          0.65,
        );
      }
      if (trees && x / W > 0.37 && r() < 0.14) {
        let h = (2 + r() ** 3 * 16) * (1 + 0.18 * sin(x / 6)),
          a = x - h * 0.14;
        line(
          [
            [x, top + 1],
            [a, top - h],
          ],
          ink,
          0.85,
        );
        for (let k = 0; k < 8; k++) {
          let t = r(),
            u = a + t * (x - a) + (r() - 0.5) * h * (0.35 + t * 0.75),
            v = top - h + t * h * 0.83;
          line(
            [
              [a + t * (x - a), v + 2],
              [u, v],
            ],
            ink,
            0.65,
          );
          dot(u, v, 0.5 + r() * h * 0.17, ink, 0.45 + r() * h * 0.08);
        }
      }
    }
  }
  function ship(c, x, h, k) {
    const { line, poly } = pen(c),
      ink = "#152f32";
    c.save();
    c.translate(x, h);
    c.scale(k, k);
    poly(
      [
        [-45, -9],
        [-27, -6],
        [12, -6],
        [44, -14],
        [32, -1],
        [-32, 0],
      ],
      ink,
    );
    line(
      [
        [-39, -7],
        [-28, -4],
        [15, -4],
        [39, -10],
      ],
      "#dfa35b",
      1,
    );
    poly(
      [
        [-26, -6],
        [-26, -15],
        [-8, -15],
        [-4, -6],
      ],
      ink,
    );
    line(
      [
        [-29, -14],
        [-20, -17],
        [-6, -14],
      ],
      ink,
      2,
    );
    for (let i = -23; i < -9; i += 4)
      line(
        [
          [i, -13],
          [i, -10],
        ],
        "#f2cf8a",
        1.8,
      );
    for (const [u, s] of [
      [-17, 0.63],
      [9, 1],
    ]) {
      c.save();
      c.translate(u, -10);
      c.scale(s, s);
      line(
        [
          [0, 6],
          [0, -97],
        ],
        ink,
        2,
      );
      poly(
        [
          [0, -96],
          [-11, -96],
          [-23, -91],
          [-9, -93],
          [0, -92],
        ],
        "#b63b22",
      );
      line(
        [
          [0, -86],
          [31, 0],
        ],
        ink,
        0.65,
      );
      line(
        [
          [0, -88],
          [-31, 0],
        ],
        ink,
        0.6,
      );
      const edges = [
        [-9, -86, 8, -78],
        [-19, -80, 13, -69],
        [-24, -71, 16, -58],
        [-27, -61, 18, -47],
        [-28, -49, 18, -36],
        [-27, -36, 16, -25],
        [-25, -22, 13, -14],
        [-22, -9, 11, -5],
      ];
      for (let j = 1; j < edges.length; j++) {
        let [a, b, d, e] = edges[j - 1],
          [f, g, i, l] = edges[j];
        poly(
          [
            [a, b],
            [d, e],
            [i, l],
            [f, g],
          ],
          j % 2 ? "#b34a28" : "#ca5830",
        );
        poly(
          [
            [a, b],
            [a + 5, b + 2],
            [i, l],
            [f, g],
          ],
          "#de7439ad",
        );
        line(
          [
            [a, b + 1],
            [d, e + 1],
          ],
          "#ffe3a6",
          0.8,
        );
        line(
          [
            [a - 1, b],
            [d + 1, e],
          ],
          ink,
          1.5,
        );
        line(
          [
            [a, b],
            [f, g],
          ],
          ink,
          1,
        );
        line(
          [
            [d, e],
            [i, l],
          ],
          ink,
          1,
        );
      }
      line(
        [
          [-22, -9],
          [11, -5],
        ],
        ink,
        1.5,
      );
      line(
        [
          [0, 0],
          [0, -90],
        ],
        ink,
        1,
      );
      c.restore();
    }
    c.restore();
  }
  // Additional plates use the same shoreline and score. The night plate
  // replaces the sky before the headlands are printed, keeping stars behind land.
  function evening(c, W, seed, ink) {
    const r = random(seed + 601),
      { dot, grad } = pen(c),
      sx = W * 0.755;
    const night = ink === 3,
      fog = ink === 1;
    c.fillStyle = night
      ? grad(0, 172, "#101c38", "#233761", "#b19786")
      : fog
        ? grad(0, 172, "#c2d2d3", "#e0e6da", "#f2ecdb")
        : grad(0, 172, "#e8a188", "#ffbf82", "#ffdf92");
    c.fillRect(0, 0, W, 172);
    if (night) {
      for (let i = 0; i < W * 0.32; i++) {
        const x = r() * W,
          y = r() * 147,
          z = 0.22 + r() ** 5 * 1.14;
        dot(x, y, z, "#ffefca", z);
        if (z > 1.24) {
          dot(x, y, 0.38, "#fff2b8", z * 3.1);
          dot(x, y, z * 2.5, "#fff2b8", 0.34);
        }
      }
      const glow = c.createRadialGradient(sx, 79, 22, sx, 79, 110);
      glow.addColorStop(0, "#ffde8d55");
      glow.addColorStop(1, "#ffdc9100");
      c.fillStyle = glow;
      c.fillRect(sx - 110, 0, 220, 170);
      dot(sx, 79, 44, "#ffedbd");
      for (let i = 0; i < 850; i++) {
        const x = r() * 84 - 42,
          y = r() * 84 - 42;
        if (x * x + y * y < 1700)
          dot(sx + x, 79 + y, 0.3 + r() * 0.9, "#a28a5238");
      }
    } else dot(sx, fog ? 86 : 122, fog ? 48 : 61, fog ? "#fff8dd" : "#cf3b2c");
    for (let i = 0; i < W / 5; i++) {
      const x = r() * W,
        y = 99 + r() * 60;
      dot(
        x,
        y,
        4 + 60 * r() ** 3,
        night ? "#a7add02a" : fog ? "#fffdf580" : "#ffdf9866",
        0.25 + r() * 1.1,
      );
    }
  }
  function glaze(g, w, h, seed, ink) {
    const night = ink === 3,
      fog = ink === 1,
      r = random(seed + 902);
    g.save();
    g.scale(h / H, h / H);
    const W = (w * H) / h,
      { dot } = pen(g);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = night ? "#8396bd" : fog ? "#bacbdb" : "#e29b82";
    g.fillRect(0, 164, W, H);
    g.globalCompositeOperation = "source-over";
    if (night) {
      g.fillStyle = "#0b193a40";
      g.fillRect(0, 164, W, H);
      for (let i = 0; i < 95; i++) {
        const x = r() * W;
        if (x > W * 0.28 && x < W * 0.83) continue;
        dot(x, 161 - r() * 7, 0.45 + r(), "#ffda75", 0.6);
      }
    }
    if (fog) {
      g.fillStyle = "#ced9dd26";
      g.fillRect(0, 120, W, H);
    }
    for (let i = 0; i < 660; i++) {
      const z = r() ** 2,
        x = W * 0.755 + (r() + r() - 1) * (26 + z * 103),
        y = 165 + z * 280;
      dot(
        x,
        y,
        0.6 + r() ** 3 * (6 + z * 14),
        night ? "#ffe7a580" : fog ? "#fff8e369" : "#ffd275a6",
        0.24 + r() * 0.52,
      );
    }
    g.restore();
  }
  function sky(c, W, seed, ink) {
    const r = random(seed),
      { dot, line, poly, grad } = pen(c),
      sx = W * 0.755;
    c.fillStyle = grad(0, 171, "#dfcba4", "#f3dfb8", "#f8e8c7");
    c.fillRect(0, 0, W, H);
    dot(sx, 98, 70, grad(28, 168, "#d63d20", "#eb6132"));
    for (let i = 0; i < 1200; i++) {
      let x = r() * 138 - 69,
        h = r() * 138 - 69;
      if (x * x + h * h < 4700)
        dot(sx + x, h + 98, 0.2 + r() * 0.9, "#f9c08866", 0.45);
    }
    // Thin horizontal cloud banks and unprinted streaks across the solar disc.
    for (let i = 0; i < W / 17; i++) {
      let x = r() * W,
        h = 12 + r() * 136;
      if (abs(x - sx) < 90 && h < 100) continue;
      let w = 14 + r() ** 2 * 140;
      for (let j = 0; j < 6; j++)
        dot(
          x + r() * w * 0.5,
          h + j * 1.9,
          w * (0.2 + r() * 0.55),
          "#fff1cf80",
          0.35 + r() * 0.85,
        );
    }
    for (let j = 0; j < 6; j++)
      dot(
        sx + 44 + 32 * sin(j * 7),
        114 + j * 7,
        25 + r() * 56,
        "#f8e2bb",
        0.6 + r(),
      );
    if (ink) evening(c, W, seed, ink);
    land(
      c,
      W,
      seed + 1,
      [
        [0, 48],
        [0.22, 57],
        [0.29, 33],
        [0.36, 53],
        [0.39, 37],
        [0.48, 7],
        [0.53, 0],
        [0.62, 0],
        [0.67, 18],
        [0.7, 8],
        [0.79, 0],
        [0.91, 40],
        [1, 59],
      ],
      ink === 3 ? "#434d68" : "#9eae9b",
      "#f4e5bd99",
    );
    land(
      c,
      W,
      seed + 2,
      [
        [0, 84],
        [0.1, 70],
        [0.2, 96],
        [0.32, 26],
        [0.38, 13],
        [0.46, 0],
        [0.77, 0],
        [0.82, 11],
        [0.86, 37],
        [0.9, 27],
        [0.928, 105],
        [0.94, 96],
        [0.975, 130],
        [1, 111],
      ],
      ink === 3 ? "#233555" : "#668d84",
      "#d7d8af9c",
    );
    land(
      c,
      W,
      seed + 3,
      [
        [0, 91],
        [0.046, 111],
        [0.07, 102],
        [0.113, 127],
        [0.15, 77],
        [0.19, 60],
        [0.218, 32],
        [0.27, 23],
        [0.31, 0],
        [0.37, 7],
        [0.4, 0],
        [0.84, 0],
        [0.893, 20],
        [0.913, 44],
        [0.94, 90],
        [0.958, 104],
        [0.979, 79],
        [1, 95],
      ],
      ink === 3 ? "#15273f" : "#244e4c",
      "#a6ba938c",
      true,
    );
    c.fillStyle = grad(164, 239, "#ead7a4", "#94b8a7", "#578e88");
    c.fillRect(0, 164, W, H);
    for (let j = 0; j < W * 1.8; j++) {
      let x = r() * W,
        h = 164 + r() ** 2 * 68,
        w = 0.4 + r() ** 3 * 23;
      dot(
        x,
        h,
        w,
        abs(x - sx) < r() * 64
          ? "#fff1bd"
          : r() < 0.55
            ? "#f7eacc99"
            : "#255e6066",
        0.2 + r() * 0.65,
      );
    }
    ship(c, W * 0.545, 174, min(1, W / 790));
    if (W > 730) ship(c, W * 0.646, 166, 0.23);
    for (let j = 0; j < 9; j++) {
      let x = W * (0.374 + (0.149 * j) / 10),
        h = 45 + 26 * sin(j * 0.54) + r() * 23,
        w = (4 + r() * 9) * min(1, W / 800),
        a = (r() - 0.4) * 0.6;
      c.save();
      c.translate(x, h);
      c.rotate(a);
      poly(
        [
          [-w, -w * 0.36],
          [-w * 0.4, -w * 0.3],
          [0, -w * 0.06],
          [w * 0.36, -w * 0.44],
          [w, -w * 0.61],
          [w * 0.39, -w * 0.29],
          [0, w * 0.14],
          [-w * 0.43, -w * 0.17],
        ],
        "#213d3c",
      );
      c.restore();
    }
  }
  // Shape-preserving cubic interpolation keeps all four lines inside their lanes.
  function sample(v, t) {
    let f = clamp(t) * 31,
      i = min(30, floor(f)),
      u = f - i,
      a = v[i],
      b = v[i + 1],
      d = b - a;
    let slope = (x, z) => (x * z <= 0 ? 0 : (2 * x * z) / (x + z));
    let m = i ? slope(a - v[i - 1], d) : d,
      n = i < 30 ? slope(d, v[i + 2] - b) : d;
    return a + (m + u * (3 * d - 2 * m - n + u * (m + n - 2 * d))) * u;
  }
  const inks = [
    ["#6aab98", "#327574"],
    ["#348482", "#155867"],
    ["#176074", "#103e54"],
    ["#103e50", "#091f32"],
  ];
  function wave(c, W, s, i) {
    const r = random(s.seed + 97 * i),
      { dot, line, poly, grad } = pen(c),
      v = s.tracks[i].values;
    const h = (x) => H * y(i, sample(v, x / W)),
      top = H * y(i, 1);
    const edge = Array.from({ length: Math.ceil(W) + 1 }, (_, x) => [x, h(x)]);
    c.save();
    poly([[0, H], ...edge, [W, H]], grad(top + 12, top + 125, ...inks[i]));
    c.clip();
    // Long curving cuts echo the contour. Broken strokes expose the ink beneath.
    for (let j = 0; j < 42; j++) {
      let z = 3 + j * 3.65,
        p = [];
      let color =
        j % 6 === 0 ? "#071f3190" : j % 3 === 0 ? "#f4e6b489" : "#c1dfbb65";
      for (let x = 0; x <= W + 2; x += 2) {
        let b =
          h(x + z * 0.28) +
          z +
          min(1, z / 30) *
            (6 * sin(x / 42 + j * 0.12 + i) + 3 * sin(x / 15 + j * 0.19));
        p.push([x, b + noise(x / 4, j) * 0.65]);
        if (r() < 0.023 || x >= W) {
          line(p, color, 0.45 + r() * (j < 4 ? 1.65 : 0.95));
          p = [];
          x += r() ** 2 * 32;
        }
      }
    }
    // Small scalloped combs carved in groups, in the tradition of seigaiha.
    for (let j = 0; j < W / 12; j++) {
      let x = r() * W,
        b = h(x) + 20 + r() * 95,
        w = 8 + r() * 20;
      for (let k = 0; k < 5; k++) {
        let p = [],
          a = w * (1 - k * 0.16);
        for (let u = -1; u <= 1.01; u += 0.08)
          p.push([x + u * a, b - a * 0.46 * sqrt(max(0, 1 - u * u))]);
        line(p, "#f9edbb55", 0.8);
      }
    }
    for (let j = 0; j < W * 1.6; j++) {
      let x = r() * W,
        b = h(x) + r() * 130;
      dot(
        x,
        b,
        0.5 + 4 * r() ** 4,
        r() < 0.5 ? "#f1e5b87a" : "#062d4266",
        0.28 + r() * 0.45,
      );
    }
    c.restore();
    line(edge, "#153f46", 3.8);
    line(edge, "#ffedc3", 2.25);
    for (let x = 0; x < W; x += 0.65 + r() * 1.7) {
      let a = h(x),
        swell = clamp(0.3 + (h(x - 14) + h(x + 14) - 2 * a) / 24);
      if (r() > swell) continue;
      let w = 1 + r() * 3;
      for (let k = 0; k < 6; k++)
        dot(
          x + (r() - 0.5) * 8,
          a + (r() - 0.45) * w * 3,
          w * (0.15 + 0.58 * r()),
          "#f8ebc8",
          w * (0.12 + 0.44 * r()),
        );
      if (swell > 0.55) dot(x + r() * 9, a - r() * 13, 0.5 + r(), "#fff2ca");
    }
  }
  let paper;
  function grain(c, w, h) {
    if (!paper) {
      paper = sheet(431, 431);
      let g = paper.getContext("2d"),
        img = g.createImageData(431, 431),
        r = random(230);
      for (let i = 0; i < img.data.length; i += 4) {
        let a = r() < 0.54 ? 17 : 255;
        img.data.set([a, a, a, r() < 0.025 ? r() * 88 : r() * 24], i);
      }
      g.putImageData(img, 0, 0);
      for (let i = 0; i < 1900; i++) {
        let x = r() * 431,
          b = r() * 431;
        pen(g).line(
          [
            [x, b],
            [x + r() * 8, b + r() * 3],
          ],
          r() < 0.5 ? "#fff9d820" : "#332d1f19",
          0.6,
        );
      }
    }
    c.fillStyle = c.createPattern(paper, "repeat");
    c.fillRect(0, 0, w, h);
  }
  function draw(canvas, state, beat = -1, selected = 0) {
    const attached =
      canvas.isConnected && canvas.clientWidth && canvas.clientHeight;
    const d = min(2, window.devicePixelRatio || 1);
    const w = attached ? Math.round(canvas.clientWidth * d) : canvas.width,
      h = attached ? Math.round(canvas.clientHeight * d) : canvas.height;
    if (!w || !h) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const k = h / H,
      W = w / k,
      c = canvas.getContext("2d");
    let a = cache.get(canvas);
    if (
      !a ||
      a.w !== w ||
      a.h !== h ||
      a.seed !== state.seed ||
      a.ink !== state.ink
    ) {
      a = {
        w,
        h,
        seed: state.seed,
        ink: state.ink,
        layers: [],
        base: sheet(w, h),
        scene: sheet(w, h),
      };
      const g = a.base.getContext("2d");
      g.scale(k, k);
      sky(g, W, state.seed, state.ink);
      cache.set(canvas, a);
    }
    let dirty = false;
    state.tracks.forEach((t, i) => {
      let key = t.mute + "|" + t.values.join(",");
      if (a.layers[i]?.key === key) return;
      const b = a.layers[i]?.b || sheet(w, h),
        g = b.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.scale(k, k);
      wave(g, W, state, i);
      a.layers[i] = { key, b };
      dirty = true;
    });
    if (dirty) {
      a.events = Score.events(state);
      let g = a.scene.getContext("2d");
      g.drawImage(a.base, 0, 0);
      a.layers.forEach((l, i) => {
        g.save();
        if (state.tracks[i].mute) {
          g.filter = "grayscale(85%)";
          g.globalAlpha = 0.79;
        }
        g.drawImage(l.b, 0, 0);
        g.restore();
      });
      if (state.ink) glaze(g, w, h, state.seed, state.ink);
      grain(g, w, h);
    }
    if (!dirty && a.beat === beat && a.selected === selected) return;
    a.beat = beat;
    a.selected = selected;
    c.drawImage(a.scene, 0, 0);
    c.save();
    c.scale(k, k);
    const { dot, line } = pen(c);
    if (state.tracks[selected]) {
      const v = state.tracks[selected].values;
      v.forEach((n, i) => {
        let x = (W * i) / 31,
          b = H * y(selected, n),
          r = W < 700 ? 3.4 : 4.3;
        dot(x, b, r + 1.2, "#153b3c");
        dot(x, b, r, "#fff3d1");
        if (n > 0) dot(x, b, r * 0.43, "#c74622");
      });
    }
    if (beat >= 0) {
      const t = (beat % 32) / 32,
        x = W * t;
      line(
        [
          [x, 0],
          [x, H],
        ],
        "#14334055",
        3,
      );
      line(
        [
          [x, 0],
          [x, H],
        ],
        "#ffefd0",
        1.4,
      );
      for (let i = 0; i < 4; i++) {
        let tr = state.tracks[i],
          b = H * y(i, sample(tr.values, t));
        if (tr.mute || !tr.volume) continue;
        const hits = a.events.filter(
          (e) =>
            e.track === i &&
            beat >= e.beat &&
            beat - e.beat < Math.max(0.45, e.duration),
        );
        if (!hits.length) continue;
        const hit = hits.at(-1),
          age = beat - hit.beat;
        let p = Math.min(1, age / 0.5),
          r = 5 + 2 * (1 - p);
        if (age < 0.6) {
          c.save();
          c.globalAlpha = (1 - age / 0.6) * hit.velocity;
          c.strokeStyle = "#ffebae";
          c.lineWidth = 1.6;
          c.beginPath();
          c.ellipse(x, b, 10 + age * 80, 4 + age * 24, 0, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        dot(x, b, r * 2.4, "#ffdd8044");
        dot(x, b, r, "#fff3bf");
        dot(x, b, r * 0.58, "#e65125");
        if (p < 1 && sample(tr.values, t) > 0.01)
          for (let j = 0; j < 5; j++)
            dot(
              x - 14 * p + 8 * sin(j * 9 + p),
              b - (8 + j * 4) * p,
              1.4 * (1 - p) + 0.1,
              "#fff5c8",
            );
      }
    }
    c.restore();
  }
  return { draw, y, value };
})();
