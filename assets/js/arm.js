/* A small orthographic renderer for the articulated arm. Works without a GPU. */
(() => {
  "use strict";
  const scene = document.querySelector(".arm-stage");
  if (!scene) return;
  const canvas = scene.querySelector(".robot");
  const surface = document.createElement("canvas");
  const ctx = surface.getContext("2d", { alpha: true });
  const displayContext = canvas.getContext("2d", { alpha: true });
  if (
    !ctx ||
    !displayContext ||
    !("Path2D" in window) ||
    !("ResizeObserver" in window) ||
    !("IntersectionObserver" in window)
  )
    return;
  const { sin, cos, sqrt, hypot, atan2, acos, PI, max, min, abs, round, floor, ceil, pow } = Math;
  // World units use the 680 by 482 drawing area. A and B are the link lengths,
  // S the shoulder height, L the wrist-to-grip distance and Z the pickup plane.
  const TAU = 2 * PI,
    W = 680,
    H = 482,
    A = 222,
    B = 245,
    S = 108,
    L = 113,
    Z = 38;
  const ca = cos(0.32),
    sa = sin(0.32),
    cb = cos(0.2),
    sb = sin(0.2);
  const clamp = (v, l = 0, h = 1) => max(l, min(h, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const screen = (x, y, z) => [510 + ca * x + sa * (sb * y + cb * z), 412 - cb * y + sb * z];
  const unproject = (u, v, z = Z) => {
    const y = (412 - v + sb * z) / cb;
    return [(u - 510 - sa * (sb * y + cb * z)) / ca, y, z];
  };

  // RGB base, width of the studio highlights and reflector strength.
  const pearl = [211, 224, 242, 0.5, 0.5],
    snow = [236, 244, 253, 0.34, 0.45],
    brushed = [140, 161, 188, 0.8, 0.85],
    chrome = [174, 197, 225, 1, 1],
    graphite = [38, 54, 75, 0.7, 0.53],
    ink = [14, 23, 36, 0.55, 0.31],
    rubber = [11, 17, 27, 0.1, 0.1],
    shadow = [6, 11, 20, 0.02, 0.02],
    cobalt = [10, 87, 211, 0.62, 0.48],
    azure = [32, 135, 255, 0.62, 0.52],
    enamel = [18, 56, 120, 0.5, 0.34],
    led = [65, 187, 255, 0, 0, 1],
    ice = [153, 231, 255, 0, 0, 1],
    groove = [44, 62, 86, 0.28, 0.18];
  const colors = [
    pearl,
    snow,
    brushed,
    chrome,
    graphite,
    ink,
    rubber,
    shadow,
    cobalt,
    azure,
    enamel,
    led,
    ice,
    groove,
  ];
  // Sample the studio environment once. The joints and moving links share the lights.
  const paints = colors.map((m) => {
    const table = new Uint32Array(129 * 129);
    for (let i = 0; i < 129 * 129; i++) {
      let x = ((i % 129) - 64) / 64,
        y = (floor(i / 129) - 64) / 64,
        z = sqrt(max(0, 1 - x * x - y * y));
      const u = 2 * x * z,
        v = 2 * y * z,
        w = 2 * z * z - 1;
      const k = clamp(-0.48 * x + 0.76 * y + 0.48 * z);
      const fill = clamp(0.6 * x + 0.5 * y + 0.42 * z);
      const edge = pow(1 - z, 3.8);
      const band = (d, width) => Math.exp(-pow(d / width, 2));
      const strip =
        band(u + 0.64 + 0.09 * v, 0.19) * (0.45 + 0.5 * max(0, v)) +
        band(u - 0.88, 0.08) * 0.59 +
        band(v - 0.86 + 0.09 * u, 0.17) * 0.72 +
        band(v + 0.68 - 0.12 * u, 0.045) * 0.32;
      const broad = band(v - 0.28 + 0.14 * u, 0.4) * clamp(0.5 - u) * 0.3;
      const bounce = 0.26 + 0.38 * k + 0.16 * fill + 0.44 * z + 0.063 * y + 0.07 * max(0, v);
      const metal = 0.46 + 0.14 * v + 0.19 * k + 0.23 * band(u, 0.28) + 0.11 * pow(w, 2);
      const t = mix(bounce, metal, m[3] * 0.68) + m[3] * (strip * 0.33 + broad);
      const s = m[4] * (strip * 0.24 + 0.42 * edge + 0.08 * broad);
      const c = (j) => clamp(m[j] * t + 255 * s * [0.78, 0.91, 1][j] + [0, 6, 16][j] * max(0, -y), 0, 255);
      const [r, g, b] = m[5] ? m : [c(0), c(1), c(2)];
      table[i] = r | (g << 8) | (b << 16);
    }
    return table;
  });

  // Shape constructors. Each part is modelled in its own local frame.
  let pos, idx;
  function mesh(make) {
    pos = [];
    idx = [];
    make();
    return {
      v: new Float32Array(pos),
      f: new Uint32Array(idx),
      proj: new Float32Array((pos.length / 8) * 6),
    };
  }
  const I = (x, y, z) => [x, y, z],
    X = (x, y, z) => [z, x, y],
    Y = (x, y, z) => [x, z, -y],
    Down = (x, y, z) => [x, -z, y];
  function join(start, n) {
    for (let j = 0; j < n; j++) {
      const a = start + j,
        b = start + ((j + 1) % n);
      idx.push(a, b, b + n, a, b + n, a + n);
    }
  }
  // Profiles run along the spindle axis, starting at the back cap.
  function lathe(axis, x, y, z, profile, n = 48, phase = 0) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [d, r, m, ao = 1] = profile[j],
        [d1, r1, , ao1 = 1] = profile[j + 1];
      let h = hypot(d1 - d, r1 - r);
      if (!h) continue;
      const start = pos.length / 8,
        id = colors.indexOf(m),
        s = (d1 - d) / h,
        k = (r - r1) / h;
      for (let b = 0; b <= 1; b++)
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n + phase,
            U = cos(a),
            V = sin(a),
            radius = b ? r1 : r;
          const p = axis(radius * U, radius * V, b ? d1 : d),
            norm = axis(s * U, s * V, k);
          pos.push(x + p[0], y + p[1], z + p[2], ...norm, id, b ? ao1 : ao);
        }
      join(start, n);
    }
  }
  function rounded(axis, x, y, z, rows, steps = 5) {
    // Continuous rounded rectangular cross-sections, including tapered shells.
    const n = 4 * (steps + 1);
    function point(row, i) {
      const c = floor(i / (steps + 1)),
        a = ((c + (i % (steps + 1)) / steps) * PI) / 2;
      const [d, w, h, r] = row;
      const u = c === 0 || c === 3 ? 1 : -1,
        v = c < 2 ? 1 : -1;
      return [u * (w - r) + cos(a) * r, v * (h - r) + sin(a) * r, cos(a), sin(a)];
    }
    for (let j = 0; j < rows.length - 1; j++) {
      const a = rows[j],
        b = rows[j + 1],
        start = pos.length / 8,
        id = colors.indexOf(a[4]);
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < n; i++) {
          const p = point(a, i),
            q = point(b, i),
            u = k ? q : p,
            row = k ? b : a;
          const dx = b[0] - a[0],
            dz = (p[0] - q[0]) * p[2] + (p[1] - q[1]) * p[3];
          const len = hypot(dx, dz) || 1;
          const v = axis(u[0], u[1], row[0]);
          const normal = axis((p[2] * dx) / len, (p[3] * dx) / len, dz / len);
          pos.push(x + v[0], y + v[1], z + v[2], ...normal, id, row[5] ?? 1);
        }
      join(start, n);
    }
  }
  function box(x, y, z, w, h, d, r, mat, bevel = 1, edge = mat) {
    const b = min(bevel, d * 0.49, r * 0.9),
      a = w / 2,
      k = h / 2,
      t = d / 2;
    rounded(
      I,
      x,
      y,
      z,
      [
        [-t, 0, 0, 0, mat],
        [-t, a - b, k - b, r - b, mat],
        [-t + b, a, k, r, mat],
        [t - b, a, k, r, edge],
        [t, a - b, k - b, r - b, mat],
        [t, 0, 0, 0],
      ],
      4,
    );
  }
  function screw(x, y, z, r, axis = I) {
    const at = (d, k, m, s = 1) => [d * r, k * r, m, s];
    lathe(
      axis,
      x,
      y,
      z,
      [
        at(-0.55, 1.19, ink),
        at(0.02, 1.19, graphite),
        at(0.02, 0.93, brushed),
        at(0.18, 0.84, chrome),
        at(0.18, 0, chrome),
      ],
      12,
    );
    lathe(axis, x, y, z, [at(0.185, 0.53, shadow), at(0.185, 0, ink)], 6, PI / 6);
  }

  // Machined foot, indexing ring and rotating shoulder support.
  const foot = mesh(() => {
    lathe(
      Y,
      0,
      0,
      0,
      [
        [0, 0, rubber],
        [0, 106, graphite, 0.35],
        [3, 111, ink],
        [9, 111, brushed],
        [11, 111, chrome],
        [14, 108, graphite],
        [14, 100, ink, 0.68],
        [15, 98, graphite],
        [16, 97, graphite],
        [18, 96, graphite],
        [19, 95, ink],
        [19, 92, shadow],
        [20, 88, ink, 0.44],
        [23, 88, azure],
        [24, 88, led],
        [26.5, 88, azure],
        [28, 88, graphite],
        [31, 88, brushed],
        [33, 86, chrome],
        [34, 83, ink],
        [34, 79, ink, 0.37],
        [37, 79, pearl, 0.66],
        [40, 82, pearl, 0.82],
        [45, 82, pearl],
        [56, 77, pearl],
        [61, 73, snow],
        [63, 68, brushed],
        [63, 64, ink, 0.6],
        [65, 62, cobalt],
        [68, 61, azure],
        [69, 61, graphite],
        [71, 57, graphite],
        [87, 50, ink, 0.67],
        [90, 44, ink],
        [90, 0, ink],
      ],
      96,
    );
    for (let i = 0; i < 10; i++) screw(cos((TAU * i) / 10) * 102, 14, sin((TAU * i) / 10) * 102, 4, Y);
    for (let i = 0; i < 36; i++) {
      const a = (TAU * i) / 36;
      lathe(
        Y,
        90 * cos(a),
        16,
        90 * sin(a),
        [
          [0, 2.1, shadow],
          [4, 2.1, ink],
          [4, 0, ink],
        ],
        6,
      );
    }
    box(0, 82, -23, 98, 83, 59, 19, graphite, 6, brushed);
    box(0, 78, 11, 101, 63, 38, 19, pearl, 6);
  });
  function motor(r, back, front, accent, boltCount) {
    const k = r / 50;
    const F = (dz, r, m, a = 1) => [front + dz * k, r * k, m, a],
      R = (dz, r, m, a = 1) => [back + dz * k, r * k, m, a];
    lathe(
      I,
      0,
      0,
      0,
      [
        R(0, 0, ink),
        R(0, 36, graphite),
        R(3, 43, brushed),
        R(6, 45, ink),
        R(11, 45, shadow),
        R(12, 44, ink),
        R(14, 44, brushed),
        R(16, 47, pearl),
        R(20, 49, pearl, 0.86),
        F(-25, 49, brushed, 0.84),
        F(-23, 48, shadow),
        F(-22, 46, ink),
        F(-18, 46, graphite),
        F(-17, 49, pearl),
        F(-13, 50, snow),
        F(-8, 50, pearl),
        F(-5, 49, pearl),
        F(-3, 47, pearl),
        F(-2, 44, brushed),
        F(-2, 42, shadow, 0.65),
        F(-1, 41, graphite),
        F(1, 40, ink),
        F(1, 37.5, cobalt),
        F(2, 36.5, accent),
        F(2, 34.4, azure),
        F(2.4, 33.5, led),
        F(2.4, 32.2, cobalt),
        F(3, 31.8, ink),
        F(3, 30, graphite),
        F(5.3, 28, brushed),
        F(5.3, 26.8, ink),
        F(5.7, 25.9, graphite),
        F(5.7, 22, graphite),
        F(5.8, 0, graphite),
      ],
      64,
    );
    for (let i = 0; i < boltCount; i++) {
      const a = (TAU * (i + 0.5)) / boltCount;
      screw(cos(a) * 45 * k, sin(a) * 45 * k, front - 1.95 * k, 1.98 * k);
    }
  }
  const shoulder = mesh(() => {
    motor(57, -76, 45, azure, 10);
    lathe(I, 0, 0, 51.6, [
      [0, 27, graphite],
      [0.4, 26.4, ink],
      [0.7, 26, ink],
      [0.7, 0, ink],
    ]);
  });
  const elbow = mesh(() => {
    motor(46, -65, 60, azure, 8);
    lathe(I, 0, 0, 65, [
      [0, 21, ink],
      [1.2, 21, graphite],
      [2, 20, chrome],
      [2, 18.3, graphite],
      [2.5, 17.6, brushed],
      [3.1, 17, chrome],
      [3.4, 15, brushed],
      [3.4, 9, chrome],
      [2.7, 8, ink],
      [2.7, 0, ink],
    ]);
    screw(0, 0, 68, 6.45);
  });
  const wrist = mesh(() => {
    motor(32, -12, 74, cobalt, 6);
    lathe(
      I,
      0,
      0,
      78,
      [
        [0, 10, brushed],
        [1, 8, brushed],
        [1, 6, chrome],
        [1.3, 5, ink],
        [1.3, 0, ink],
      ],
      32,
    );
  });
  function link(len, w, b, logo) {
    const D = len;
    // Tapered ceramic covers fitted over a dark structural spine.
    const row = (x, k, mat, ao = 1) => [x, w * k, b * k, min(17 * k, w * k, b * k), mat, ao];
    rounded(
      X,
      0,
      0,
      0,
      [
        row(0, 0, ink),
        row(0, 0.82, graphite),
        row(12, 0.93, graphite, 0.36),
        row(41, 0.95, brushed, 0.7),
        row(45, 0.99, graphite),
        row(53, 0.99, shadow),
        row(55, 0.94, cobalt),
        row(59, 0.94, azure),
        row(60, 0.98, pearl, 0.74),
        row(64, 1.02, pearl, 0.91),
        row(78, 1.018, pearl),
        row(102, 0.981, pearl),
        row(D - 86, 0.91, pearl),
        row(D - 70, 0.88, pearl),
        row(D - 56, 0.87, pearl),
        row(D - 51, 0.846, pearl),
        row(D - 48, 0.8, brushed),
        row(D - 47, 0.785, ink),
        row(D - 45, 0.8, graphite),
        row(D - 40, 0.87, graphite, 0.88),
        row(D - 17, 0.78, graphite, 0.39),
        row(D, 0.7, ink),
        row(D, 0, ink),
      ],
      8,
    );
    const mid = (D + 12) / 2;
    for (let i = 0; i < 3; i++) {
      const x = 76 + i * 6;
      box(x, 0, b * (1.021 - (x - 78) * 0.00165), 2.65, w * 0.74, 1.4, 1.3, ink, 0.4, brushed);
    }
    // Slim access panel with its status light and flush fasteners.
    if (!logo) {
      box(mid + 12, 0, b * 0.935, 67, 13, 4, 6.4, brushed, 1.6, chrome);
      box(mid + 12, 0, b * 0.935 + 2.25, 63, 9, 1.6, 4.4, ink, 0.5, graphite);
      box(mid + 30, 0, b * 0.935 + 3.1, 18, 3.8, 1, 1.8, led, 0.4, azure);
    }
    if (logo) {
      for (let i = 0; i < 3; i++) {
        const x = 171 + i * 5.2;
        box(x, 0, b * 0.899, 3.8, 20, 1.9, 1.1, [enamel, cobalt, azure][i], 0.5);
      }
    }
    for (const x of [70, len - 58])
      for (const v of [-1, 1]) {
        screw(x, v * w * 0.49, b * (x === 70 ? 1.016 : 0.87), 1.85);
      }
  }
  const upper = mesh(() => link(A, 37, 28, false)),
    lower = mesh(() => link(B, 30, 23, true));
  const hand = mesh(() => {
    lathe(Down, 0, 0, 0, [
      [5, 17, ink],
      [21, 20, graphite, 0.58],
      [27, 21, brushed],
      [30, 22, chrome],
      [32, 22, ink],
      [34, 19, ink],
      [36, 19, cobalt],
      [38, 20, azure],
      [39, 19, graphite],
      [47, 18, brushed],
      [48, 19, chrome],
      [53, 20, graphite],
      [53, 0, ink],
    ]);
    box(0, -59, 0, 83, 23, 41, 6.5, graphite, 3.2, brushed);
    box(0, -59, 20, 54, 18, 6, 2.5, ink, 1.4, brushed);
    box(0, -58, 23.1, 23, 4, 1, 2, led, 0.4, azure);
    box(0, -70, 0, 76, 6, 29, 1.1, brushed, 0.6, chrome);
    for (const s of [-1, 1]) screw(34 * s, -59, 20.5, 2.5);
  });
  const jaws = [-1, 1].map((s) =>
    mesh(() => {
      box(-s * 5, -76, 0, 24, 12, 25, 2.5, ink, 1.4, brushed);
      box(0, -93, 0, 13, 30, 20, 2, brushed, 1.5, chrome);
      box(0, -108, 0, 10.5, 28, 19, 2.6, graphite, 1.4, brushed);
      box(-s * 6, -112, 0, 4, 23, 16, 1.55, rubber, 0.7);
      box(0, -117.5, 9.65, 7, 3, 1, 1, azure, 0.35);
      for (const y of [-81, -92]) screw(0, y, 10.4, 2.15);
    }),
  );
  const block = mesh(() => {
    box(0, 0, 0, 56, 56, 40, 6.2, enamel, 3.3, azure);
    box(0, 0, 0, 51, 57, 35, 3.3, cobalt, 1, azure);
    box(0, 0, 19, 54, 54, 5.4, 5.2, cobalt, 1.5, led);
    box(0, 0, 21.5, 51, 51, 2, 4.2, enamel, 0.8, azure);
  });

  // Z-buffered, smooth shaded triangle rasterization. No external model or rendering library.
  let width, height, image, scale, pixels, depth;
  function resize(w) {
    scale = w / W;
    width = w;
    height = round(H * scale);
    surface.width = width;
    surface.height = height;
    image = ctx.createImageData(width, height);
    pixels = new Uint32Array(image.data.buffer);
    depth = new Float32Array(pixels.length);
  }
  function draw(part, tx, ty, tz, angle = 0, light = 1) {
    const c = cos(angle),
      s = sin(angle);
    const a = ca * c + sa * sb * s,
      b = sa * sb * c - ca * s,
      h = sa * cb;
    const d = cb * s,
      e = cb * c;
    const j = ca * sb * s - sa * c,
      k = ca * sb * c + sa * s,
      g = ca * cb;
    const ox = 510 + ca * tx + sa * sb * ty + h * tz,
      oy = 412 - cb * ty + sb * tz,
      oz = -sa * tx + ca * sb * ty + g * tz;
    const { v, f, proj: p } = part;
    for (let i = 0, o = 0; i < v.length; i += 8, o += 6) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2];
      let u = v[i + 3],
        q = v[i + 4],
        t = v[i + 5];
      p[o] = (a * x + b * y + h * z + ox) * scale;
      p[o + 1] = (oy - d * x - e * y + sb * z) * scale;
      p[o + 2] = j * x + k * y + g * z + oz;
      const nx = a * u + b * q + h * t,
        ny = d * u + e * q - sb * t;
      const rgb = paints[v[i + 6]][round(64 + 64 * nx) + 129 * round(64 + 64 * ny)];
      let shade = light * v[i + 7];
      if (part === upper || part === lower) {
        const f = part === upper ? 1 : 0;
        const offset = f ? y : -y;
        shade *=
          clamp(0.93 + offset * 0.006, -1, 1.08) *
          clamp(0.73 + min(x - 40, (f ? A : B) - x - 33) * 0.006, 0.5, 1);
      }
      if (part === foot) shade *= clamp(0.95 - x * 0.001, 0.74, 1);
      if (part === block) shade *= 0.98 + y * 0.009 - x * 0.004;
      p[o + 3] = min(255, (rgb & 255) * shade);
      p[o + 4] = min(255, ((rgb >> 8) & 255) * shade);
      p[o + 5] = min(255, (rgb >> 16) * shade);
    }
    for (let i = 0; i < f.length; i += 3) triangle(p, f[i] * 6, f[i + 1] * 6, f[i + 2] * 6);
  }
  function triangle(p, a, b, c) {
    const x = p[a],
      y = p[a + 1],
      dx = p[b] - x,
      dy = p[b + 1] - y,
      X = p[c] - x,
      Y = p[c + 1] - y;
    const det = dx * Y - dy * X;
    if (det > -0.002) return;
    const l = max(0, ceil(x + min(0, dx, X))),
      r = min(width - 1, floor(x + max(0, dx, X)));
    const top = max(0, ceil(y + min(0, dy, Y))),
      bottom = min(height - 1, floor(y + max(0, dy, Y)));
    if (l > r || top > bottom) return;
    const du = Y / det,
      dv = -dy / det,
      tu = -X / det,
      tv = dx / det;
    const z = p[a + 2],
      z1 = p[b + 2] - z,
      z2 = p[c + 2] - z;
    const red = p[a + 3],
      r1 = p[b + 3] - red,
      r2 = p[c + 3] - red;
    const green = p[a + 4],
      g1 = p[b + 4] - green,
      g2 = p[c + 4] - green;
    const blue = p[a + 5],
      b1 = p[b + 5] - blue,
      b2 = p[c + 5] - blue;
    for (let v = top; v <= bottom; v++) {
      let u0 = (l - x) * du + (v - y) * tu,
        u1 = (l - x) * dv + (v - y) * tv;
      let index = v * width + l;
      for (let i = l; i <= r; i++, index++, u0 += du, u1 += dv) {
        if (u0 < -0.00001 || u1 < -0.00001 || u0 + u1 > 1.00001) continue;
        const t = z + u0 * z1 + u1 * z2;
        if (t < depth[index]) continue;
        depth[index] = t;
        pixels[index] =
          0xff000000 |
          ((blue + u0 * b1 + u1 * b2) << 16) |
          ((green + u0 * g1 + u1 * g2) << 8) |
          ((red + u0 * r1 + u1 * r2) | 0);
      }
    }
  }

  const items = [...scene.querySelectorAll(".cargo")];
  const slots = items.map((item) => Number(item.style.getPropertyValue("--slot")));
  const ground = 389;
  const rest = [156, 248, 0.51, 7];
  function render([x, y, tilt, opening], picked = -1, lift = 0) {
    // Position the wrist above the grip, then solve the shoulder and elbow
    // with the law of cosines. Clamp the reach to keep both links rigid.
    const [X, Y] = unproject(x, y);
    let wx = X + L * sin(tilt),
      wy = Y + L * cos(tilt);
    const reach = hypot(wx, wy - S);
    const dist = clamp(reach, abs(A - B) + 1, A + B - 0.5);
    if (dist !== reach) {
      wx *= dist / reach;
      wy = S + ((wy - S) * dist) / reach;
      [x, y] = screen(wx - L * sin(tilt), wy - L * cos(tilt), Z);
    }
    const a = atan2(wy - S, wx) - acos(clamp((A * A + dist * dist - B * B) / (2 * A * dist), -1, 1));
    const ex = cos(a) * A,
      ey = S + sin(a) * A;
    const b = atan2(wy - ey, wx - ex);
    pixels.fill(0);
    depth.fill(-1000);
    draw(foot, 0, 0, 0);
    draw(upper, 0, S, -29, a);
    draw(shoulder, 0, S, 0);
    draw(lower, ex, ey, 24, b);
    draw(elbow, ex, ey, 0);
    draw(wrist, wx, wy, 0);
    draw(hand, wx, wy, Z, -tilt);
    for (let i = 0; i < 2; i++) {
      const u = (i === 0 ? -1 : 1) * (36 + opening);
      draw(jaws[i], wx + cos(tilt) * u, wy - sin(tilt) * u, Z, -tilt);
    }
    for (let i = 0; i < slots.length; i++) {
      const rise = i === picked ? lift : 0;
      draw(block, ...unproject(slots[i], ground - rise), 0, i === picked ? 1.32 : 1);
    }
    ctx.putImageData(image, 0, 0);
    decorate({ ex, ey, wx, wy, a, b });
    displayContext.globalCompositeOperation = "copy";
    displayContext.imageSmoothingQuality = width === full ? "high" : "low";
    displayContext.drawImage(surface, 0, 0, canvas.width, canvas.height);
    targetMark.setAttribute("transform", "translate(" + x + " " + y + ")");
  }

  const mark = document.querySelector(".brand img");
  function decorate({ ex, ey, wx, wy, a, b }) {
    ctx.save();
    ctx.scale(scale, scale);
    const local = (X, Y, Z, t = 0) =>
      ctx.setTransform(
        scale * (ca * cos(t) + sa * sb * sin(t)),
        -scale * cb * sin(t),
        scale * (ca * sin(t) - sa * sb * cos(t)),
        scale * cb * cos(t),
        ...screen(X, Y, Z).map((z) => z * scale),
      );
    // Cable harness and servo leads. They flex as the relative joint angles change.
    ctx.globalCompositeOperation = "destination-over";
    function conduit(path, thickness, blue = false) {
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const line = (w, color, dash = []) => {
        ctx.lineWidth = w;
        ctx.strokeStyle = color;
        ctx.setLineDash(dash);
        ctx.stroke(path);
      };
      ctx.save();
      ctx.translate(-0.75, -1.7);
      line(thickness * 0.29, blue ? "#9edbff" : "#7891ab");
      ctx.restore();
      if (!blue) line(thickness * 0.92, "#070e1e99", [0.8, 2.4]);
      line(thickness * 0.76, blue ? "#1974df" : "#223148");
      line(thickness, blue ? "#103c7a" : "#080f1c");
      line(thickness + 1.5, blue ? "#4c94cf" : "#475d78");
    }
    const ends = screen(ex, ey, -32),
      base = screen(0, S, -35),
      wrist = screen(wx, wy, 5);
    function offset(P, ang, dist, side) {
      return [P[0] + dist * cos(ang) + side * sin(ang), P[1] - dist * sin(ang) + side * cos(ang)];
    }

    function hose(shift) {
      const path = new Path2D();
      path.moveTo(...offset(base, a, 4, 36));
      path.bezierCurveTo(
        ...offset(base, a, 54, 93 + shift),
        ...offset(ends, a, -104, 57 + shift),
        ...offset(ends, a, -33, 56 + shift),
      );
      path.bezierCurveTo(
        ...offset(ends, a, 35, 61 + shift),
        ...offset(ends, b, -31, 68 + shift),
        ...offset(ends, b, 54, 56 + shift),
      );
      path.bezierCurveTo(
        ...offset(ends, b, 149, 43 + shift),
        ...offset(wrist, b, -36, 53 + shift),
        ...offset(wrist, b, -1, 17),
      );
      return path;
    }
    conduit(hose(0), 11);
    conduit(hose(-12), 4.6, true);
    // Printed details on the motor cap and the moving cover.
    ctx.globalCompositeOperation = "source-over";
    local(0, S, 52.4);
    if (mark.complete && mark.naturalWidth) ctx.drawImage(mark, -17.5, -17.5, 35, 35);
    const p = 137;
    local(ex + cos(b) * p, ey + sin(b) * p, 46, b - PI);
    ctx.fillStyle = "#13273c";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.font = "bold 13px 'IBM Plex Mono',monospace";
    ctx.fillText("RI–01", 0, 1);
    ctx.restore();
  }
  const kit = scene.closest(".arm-kit"),
    button = kit.querySelector(".track-toggle");
  const targetMark = scene.querySelector(".aim");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let active = !reduce.matches;
  let pose = rest.slice(),
    target = rest.slice(),
    raf = 0,
    last = 0;
  let selected = -1,
    pickup = null,
    touch = null,
    shown = true;
  let full = 1240,
    normal = 840,
    lastLift = 0;
  function quality(final) {
    // Draw at lower resolution during motion and supersample the resting pose.
    const n = final ? full : normal;
    if (n !== width) resize(n);
  }
  function display(pose, i, lift = 0) {
    render(pose, i, lift);

    targetMark.style.opacity = i < 0 ? "1" : "0";
    if (lift !== lastLift) {
      for (let n = 0; n < items.length; n++)
        items[n].style.setProperty("--rise", (n === i ? (100 * lift) / (H * 0.265) : 0) + "%");
      lastLift = lift;
    }
  }
  function select(i) {
    if (selected === i) return;
    selected = i;
    items.forEach((item, n) => item.classList.toggle("over", i === n));
  }
  function cue() {
    if (!raf && !document.hidden && (shown || pickup)) raf = requestAnimationFrame(anim);
  }
  const blend = (u, v, k) => u.map((x, i) => mix(x, v[i], k));
  function anim(now) {
    raf = 0;
    let still = false,
      lift = 0;
    if (pickup) {
      const time = max(0, now - pickup.start);
      const x = slots[selected],
        y = ground;
      const travel = pickup.travel,
        end = travel + 170;
      if (time < travel) {
        const f = ease(clamp(time / travel));
        pose = blend(pickup.origin, [x, 326, 0, 9], f);
        pose[1] -= sin(f * PI) * pickup.arc;
      } else if (time < end) {
        pose = [x, mix(326, y, ease((time - travel) / 170)), 0, 9];
      } else {
        const grip = ease(clamp((time - end) / 135));
        lift = 99 * ease(clamp((time - end - 145) / 300));
        pose = [x, y - lift, 0, 9 * (1 - grip)];
      }
      if (time >= end + 545) {
        // Preserve the actual link URL, including any theme hint.
        const to = pickup.href;
        pickup = null;
        last = 0;
        location.assign(to);
        return;
      }
    } else {
      const dt = last ? min(0.065, (now - last) / 1000) : 1 / 60;
      const k = 1 - Math.exp(-dt * 17.5);
      pose = blend(pose, target, k);
      still =
        abs(pose[0] - target[0]) +
          abs(pose[1] - target[1]) +
          abs(pose[2] - target[2]) * L +
          abs(pose[3] - target[3]) <
        0.24;
      if (still) pose = target.slice();
    }
    last = still ? 0 : now;
    quality(still);
    display(pose, selected, lift);
    if (!still) cue();
  }
  function pointAt(x, y, i) {
    if (!active || pickup) return;
    select(i);
    if (i >= 0) target = [slots[i], 326, 0, 9];
    else {
      // The gripper tracks the pointer exactly in its reach zone. Near the
      // limits it turns to face the pointer while keeping the cables clear.
      let u =
        x < 113 ? 113 + 42 * Math.tanh((x - 113) / 208) : x > 320 ? 320 + 68 * Math.tanh((x - 320) / 77) : x;
      u -= 19 * ease(clamp((y - 217) / 95)) * clamp((u - 350) / 38);
      const ceiling = mix(92, 181, ease(clamp((u - 114) / 154)));
      const v =
        y < 202
          ? 202 + (202 - ceiling) * Math.tanh((y - 202) / (202 - ceiling))
          : y > 276
            ? 276 + 37 * Math.tanh((y - 276) / 37)
            : y;
      const lean = clamp((264 - u) / 211, -0.57, 0.9);
      const turn = clamp((u - x) / 380, -1, 1);
      const tip = clamp(lean + turn * 0.48, -0.49, 1.12 - 0.6 * ease(clamp((v - 240) / 75)));
      const safeTop = acos(clamp((v - 67) / (L * cb), 0, 1));
      const tilt = v < 178 ? max(tip, safeTop) : tip;
      const gap = mix(10, 6, clamp((v - 146) / 160));
      target = [u, v, tilt, gap];
    }
    cue();
  }
  function pointer(e) {
    if (!active || pickup || !shown) return;
    const r = scene.getBoundingClientRect();
    const x = ((e.clientX - r.left) * W) / r.width;
    const y = ((e.clientY - r.top) * H) / r.height;
    const i = items.indexOf(e.target.closest?.(".cargo"));
    pointAt(x, y, i);
  }
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "touch" || touch === e.pointerId) pointer(e);
    },
    { passive: true },
  );
  scene.addEventListener("pointerdown", (e) => {
    if (!active || pickup || !e.isPrimary || e.button !== 0) return;
    if (e.pointerType === "touch") {
      if (!e.target.closest(".cargo")) {
        touch = e.pointerId;
        scene.setPointerCapture(touch);
      }
      pointer(e);
    }
  });
  function home() {
    if (!active || pickup) return;
    select(-1);
    target = rest.slice();
    cue();
  }
  function endTouch(e) {
    if (e.pointerId === touch) touch = null;
  }
  scene.addEventListener("pointerup", endTouch);
  scene.addEventListener("pointercancel", endTouch);
  document.documentElement.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "touch") home();
  });
  window.addEventListener("blur", home);
  items.forEach((item, i) => {
    item.addEventListener("focus", () => {
      if (item.matches(":focus-visible")) pointAt(0, 0, i);
    });
    item.addEventListener("blur", home);
    item.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      items[(i + (event.key === "ArrowRight" ? 1 : 2)) % 3].focus();
    });
    item.addEventListener("click", (event) => {
      if (
        !active ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      if (pickup) return;
      select(i);
      const distance = hypot(slots[i] - pose[0], 326 - pose[1]);
      pickup = {
        origin: pose.slice(),
        href: item.href,
        start: performance.now(),
        travel: clamp(distance * 1.25, 10, 326),
        arc: min(38, distance * 0.25),
      };
      cue();
    });
  });
  function cancel() {
    cancelAnimationFrame(raf);
    raf = 0;
    pickup = null;
    last = 0;
    touch = null;
    select(-1);
    pose = target = rest.slice();
    quality(true);
    display(pose, -1);
  }
  function tracking(on) {
    active = on;
    kit.classList.toggle("paused", !active);
    button.title = active ? "Pause tracking" : "Resume tracking";
    button.setAttribute("aria-label", button.title);
    if (!on) cancel();
  }
  button.addEventListener("click", () => tracking(!active));
  reduce.addEventListener("change", () => tracking(!reduce.matches));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (pickup) cancel();
      else home();
    }
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) cancel();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      last = 0;
      cue();
    }
  });
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    if (shown) cue();
  }).observe(scene);
  function fit() {
    const w = scene.getBoundingClientRect().width;
    canvas.width = round(clamp(w * devicePixelRatio, 500, 1400));
    canvas.height = round((canvas.width * H) / W);
    normal = round(clamp(w * min(1.7, max(devicePixelRatio, 1.35)), 590, 1024));
    full = round(clamp(w * min(3.5, max(devicePixelRatio * 1.7, 2.7)), 980, 1950));
    quality(true);
    display(pose, selected, lastLift);
  }
  fit();
  new ResizeObserver(fit).observe(scene);
  if (!mark.complete) mark.addEventListener("load", fit, { once: true });
  document.fonts.ready.then(fit);
  tracking(active);
  kit.classList.add("ready");
})();
