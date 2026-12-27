import { tones, HAIR, made, shape, finish } from '../lowpoly/shapes.js';
import { WOOD, WOOD_DARK } from './book.js';

// One small landscape thing for each month, on its cover and on its page. About one unit tall.
const heart = Array.from({ length: 14 }, (_, k) => {
  const t = -(k / 14) * Math.PI * 2;
  return [
    Math.sin(t) ** 3 * 0.46,
    (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 34 + 0.04,
  ];
});
const leafAt = (x, y, len, wide, a) =>
  [
    [0, 0],
    [0.3, 0.62],
    [0.62, 0.95],
    [0.86, 0.6],
    [1, 0],
    [0.86, -0.6],
    [0.62, -0.95],
    [0.3, -0.62],
  ]
    .reverse()
    .map(([l, w]) => [
      x + Math.cos(a) * l * len - Math.sin(a) * w * wide,
      y + Math.sin(a) * l * len + Math.cos(a) * w * wide,
    ]);
const GREEN = tones('#aab27f', '#6f8f6a'),
  PINE = tones('#5f8269', '#3f5f4c'),
  SNOW = tones('#fbfaf4', '#d6dcda', 1.03),
  ROCK = tones('#bba486', '#8f7a63'),
  SUN = tones('#efc777', '#d79a4a'),
  CORAL = tones('#cf8a72', '#a9574c'),
  BARK = tones('#8d6a4c', '#6d4f39'),
  CLAY = tones('#c98358', '#a5613d'),
  SKY = tones('#a9c0c4', '#84a0a8');
const MOTIFS = [
  (s) => {
    for (const [x, z, r, h] of [
      [-0.06, 0, 0.42, 0.86],
      [0.27, 0.14, 0.26, 0.5],
    ]) {
      const low = s.ring(x, -0.42, z, r, 8),
        mid = s
          .ring(x + 0.02, -0.42 + h * 0.56, z, r * 0.46, 8)
          .map((p) => [p[0], p[1] + (s.rnd() - 0.5) * 0.12, p[2]]);
      s.loop(low, mid, ROCK);
      s.cap(mid, [x + 0.02, -0.42 + h, z], SNOW);
    }
  },
  (s) => s.gem(heart, 0.26, tones('#d58d82', '#b35f5c')),
  (s) => {
    s.tube(0, 0, 0.03, 0.022, -0.38, 0.12, 5, GREEN);
    s.gem(leafAt(0, 0.02, 0.46, 0.13, 0.72), 0.12, tones('#cbd39a', '#9db07c'));
    s.gem(leafAt(0, 0.1, 0.44, 0.13, 2.36), 0.12, tones('#b9c68c', '#8aa573'));
    s.lump(0, -0.42, 0, 0.26, BARK, [1.1, 0.34, 0.6]);
  },
  (s) => {
    [
      [-0.27, 0.1, 0.17],
      [-0.05, 0.2, 0.24],
      [0.2, 0.12, 0.19],
      [0.36, 0.05, 0.11],
      [0.02, 0.04, 0.2],
    ].forEach(([x, y, r]) => s.lump(x, y, 0, r, SNOW, [1, 0.86, 0.8]));
    [
      [-0.22, -0.32],
      [0.02, -0.44],
      [0.25, -0.3],
    ].forEach(([x, y]) => {
      s.cone(x, y + 0.03, 0.02, 0.045, 0.15, 5, SKY);
      s.lump(x, y + 0.03, 0.02, 0.048, SKY);
    });
  },
  (s) => {
    s.tube(0, 0, 0.055, 0.04, -0.46, 0, 6, BARK);
    [
      [0, 0.16, 0.3],
      [-0.2, 0.02, 0.2],
      [0.21, 0.04, 0.19],
    ].forEach(([x, y, r]) => s.lump(x, y, 0, r, tones('#bcc686', '#7d9c6c')));
  },
  (s) => {
    s.lump(0, 0, 0, 0.25, SUN, [1, 1, 0.8]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2,
        p = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r];
      s.gem([p(0.31, -0.2), p(0.48, 0), p(0.31, 0.2)], 0.09, SUN);
    }
  },
  (s) => {
    s.gem(
      [
        [-0.4, -0.18],
        [-0.26, -0.36],
        [0.24, -0.36],
        [0.42, -0.18],
      ],
      0.16,
      CORAL,
    );
    s.box(-0.022, 0.012, -0.2, 0.46, 0, 0.04, BARK);
    s.gem(
      [
        [0.04, -0.12],
        [0.37, -0.12],
        [0.04, 0.42],
      ],
      0.11,
      SNOW,
    );
    s.gem(
      [
        [-0.06, -0.12],
        [-0.06, 0.32],
        [-0.31, -0.12],
      ],
      0.09,
      tones('#f0dfba', '#dcc392'),
    );
    s.gem(
      [
        [-0.48, -0.38],
        [-0.4, -0.47],
        [0.4, -0.47],
        [0.48, -0.38],
        [0.2, -0.35],
        [-0.18, -0.35],
      ],
      0.07,
      SKY,
    );
  },
  (s) => {
    const low = s.ring(-0.05, -0.38, 0, 0.36, 7, 0.45);
    low.forEach((a, k) => s.tri(a, low[(k + 1) % 7], [-0.05, 0.3, 0], k % 2 ? CORAL : tones('#f3e3c0', '#e2cb9b')));
    s.gem(
      [
        [-0.13, -0.38],
        [0.03, -0.38],
        [-0.05, -0.02],
      ],
      0.03,
      tones('#5a4434', '#4a372b'),
      0.36,
    );
    for (const [y, r, h] of [
      [-0.28, 0.13, 0.3],
      [-0.08, 0.1, 0.28],
    ])
      s.cone(0.38, y, 0.04, r, h, 6, PINE);
  },
  (s) => {
    s.tube(0, 0, 0.055, 0.04, -0.46, 0, 6, BARK);
    [
      [0, 0.16, 0.3],
      [-0.2, 0.02, 0.2],
      [0.21, 0.04, 0.19],
    ].forEach(([x, y, r]) => s.lump(x, y, 0, r, tones('#f0c878', '#d9973f')));
  },
  (s) => {
    s.box(-0.3, 0.3, -0.42, 0.06, -0.2, 0.2, tones('#f6e8c8', '#e4cea0'), [3, 3, 2], 0.02);
    s.box(0.12, 0.21, 0.14, 0.42, -0.05, 0.05, CLAY);
    s.patch((u, v) => [-0.36 + 0.72 * u, 0.02 + 0.36 * v, 0.27 * (1 - v)], 4, 2, tones('#7f97a3', '#5f7887'), {
      rough: 0.02,
    });
    s.patch((u, v) => [0.36 - 0.72 * u, 0.02 + 0.36 * v, -0.27 * (1 - v)], 4, 2, CORAL);
    s.gem(
      [
        [-0.09, -0.42],
        [0.09, -0.42],
        [0.09, -0.16],
        [0, -0.08],
        [-0.09, -0.16],
      ],
      0.03,
      PINE,
      0.2,
    );
  },
  (s) => {
    const a = 1.05;
    s.gem(leafAt(-0.2, -0.3, 0.82, 0.27, a), 0.16, tones('#e8bd6c', '#c98c40'));
    s.gem(leafAt(-0.3, -0.47, 0.3, 0.028, a), 0.05, BARK);
  },
  (s) => {
    s.tube(0, 0, 0.05, 0.05, -0.46, -0.3, 6, BARK);
    [
      [-0.34, 0.33, 0.4],
      [-0.1, 0.26, 0.36],
      [0.12, 0.18, 0.3],
    ].forEach(([y, r, h]) => {
      s.cone(0, y, 0, r, h, 8, PINE);
      s.cone(0, y + h * 0.52, 0, r * 0.56, h * 0.53, 8, SNOW);
    });
    s.lump(0, 0.45, 0, 0.065, SUN);
  },
];
const mug = (s) => {
  s.tube(-0.14, 0, 0.3, 0.35, 0, 0.82, 9, CORAL);
  s.loop(s.ring(-0.14, 0.82, 0, 0.35, 9), s.ring(-0.14, 0.7, 0, 0.31, 9), CORAL);
  s.cap(s.ring(-0.14, 0.7, 0, 0.31, 9), [-0.14, 0.7, 0], tones('#6a4732', '#573926'));
  const part = (k) => {
    const a = -1.5 + (k / 6) * 3,
      r = [0.3, 0.3, 0.18, 0.18],
      z = [0.07, -0.07, -0.07, 0.07];
    return r.map((n, i) => [0.17 + Math.cos(a) * n, 0.42 + Math.sin(a) * n, z[i]]);
  };
  for (let k = 0; k < 6; k++) s.loop(part(k), part(k + 1), CORAL);
};
const plant = (s) => {
  s.tube(0, 0, 0.17, 0.23, 0, 0.32, 8, CLAY);
  s.tube(0, 0, 0.26, 0.26, 0.3, 0.4, 8, CLAY);
  s.cap(s.ring(0, 0.4, 0, 0.26, 8), [0, 0.4, 0], BARK);
  [
    [0, 0.44, 0.3],
    [0, 0.62, 0.24],
    [0, 0.78, 0.16],
  ].forEach(([x, y, r]) => s.cone(x, y - 0.06, 0, r, 0.3, 8, GREEN));
};
// The feather: nib at the origin, growing upwards, curved, its two halves catching different light.
const QUILL = (() => {
  const s = shape(5),
    L = 128,
    bow = (y) => -10 * Math.sin((y / L) * 2.3),
    dark = tones('#4a3b34', '#33291f'),
    shaft = tones('#f3e6c8', '#d9c294');
  s.cap(s.ring(0, 11, 0, 2.2, 5), [0, 0, 0], dark);
  s.cap(s.ring(0, 11, 0, 2.2, 5), [0, 13, 0], dark);
  for (let k = 0; k < 7; k++) {
    const y = 10 + k * 16,
      r = 1.9 - k * 0.2;
    s.loop(s.ring(bow(y), y, 0, r, 4), s.ring(bow(y + 16), y + 16, 0, r - 0.2, 4), shaft);
  }
  const barbs = (p) => [p[1] - Math.abs(p[0] - bow(p[1])) * 0.55, Math.abs(p[0]) * 2];
  const wide = (t) => 17 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)) ** 0.75;
  for (const [side, tone] of [
    [1, made(tones('#a9574c', '#8a4145'), HAIR, barbs)],
    [-1, made(tones('#d3937b', '#bd6f60'), HAIR, barbs)],
  ])
    for (let k = 0; k < 11; k++) {
      const t0 = k / 11,
        t1 = (k + 1) / 11,
        y0 = 34 + t0 * (L - 34),
        y1 = 34 + t1 * (L - 34),
        nick = s.rnd() < 0.3 ? 0.72 : 1;
      const a = [bow(y0), y0, 0.4],
        b = [bow(y1), y1, 0.4],
        w = (t, y, n = 1) => [
          bow(y) + side * wide(t) * n * (side < 0 ? 0.8 : 1),
          y + (9 * wide(t)) / 17,
          (-5 * wide(t)) / 17,
        ];
      const c = w(t0, y0),
        d = w(t1, y1, nick),
        m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, -1.4],
        e = [(b[0] + d[0]) / 2, (b[1] + d[1]) / 2, -1.4];
      for (const [p, q, r2, u] of [
        [a, m, e, b],
        [m, c, d, e],
      ]) {
        if (side > 0) {
          s.tri(p, q, r2, tone);
          s.tri(p, r2, u, tone);
        } else {
          s.tri(q, p, u, tone);
          s.tri(q, u, r2, tone);
        }
      }
    }
  return s.done();
})();
// A strip of land for the big left page: snow, grass or autumn, with the globe's little trees.
const hillShape = (m) => {
  const s = shape(m + 400, 90),
    cold = m < 2 || m > 10,
    land = cold ? SNOW : m > 7 ? tones('#e0bb78', '#c4934f') : GREEN,
    edge = Array.from({ length: 13 }, (_, k) => {
      const a = (k / 12) * Math.PI;
      return [Math.cos(a) * 0.98, -0.5 + Math.sin(a) ** 0.8 * 0.2 + (s.rnd() - 0.5) * 0.03];
    });
  s.gem([...edge, [-0.7, -0.6], [-0.2, -0.65], [0.35, -0.64], [0.75, -0.59]], 0.12, land, -0.1, 0.62);
  for (const [x, y, r, h] of [
    [-0.74, -0.42, 0.075, 0.26],
    [-0.57, -0.37, 0.095, 0.34],
    [0.55, -0.38, 0.085, 0.3],
    [0.71, -0.42, 0.07, 0.23],
    [0.83, -0.46, 0.05, 0.16],
  ]) {
    s.cone(x, y, 0.08, r, h, 6, PINE);
    if (cold) s.cone(x, y + h * 0.62, 0.08, r * 0.46, h * 0.4, 6, SNOW);
  }
  return finish(s, 0.3);
};
const plankShape = (width) => {
  const s = shape(Math.round(width)),
    n = Math.max(6, Math.round(width / 26)),
    h = 25;
  s.patch((u, v) => [u * width, -h + v * (h - 2.2), 14], n, 1, WOOD_DARK, { rough: 0.8 });
  s.patch((u, v) => [u * width, -2.2 + v * 2.2, 14 - v * 2.2], n, 1, WOOD);
  s.patch((u, v) => [u * width, 0, 11.8 - v * 125.8], n, 5, WOOD, { rough: 0.5, way: [0, 1, 0] });
  s.patch((u, v) => [width, (v - 1) * h, 14 - u * 128], 4, 1, WOOD_DARK);
  s.patch((u, v) => [0, (v - 1) * h, -114 + u * 128], 4, 1, WOOD);
  return s.done();
};

// Made when first needed: most circles never see all twelve months.
const once = (make) => {
  const kept = {};
  return (key) => (kept[key] ??= make(key));
};
const motif = once((m) => {
  const s = shape(m + 41, 60);
  MOTIFS[m](s);
  return finish(s, 0.3);
});
// On a cover the same thing is a relief: whatever would sit inside the board is pressed flat, or it would show on the other side.
const relief = once((m) => {
  const d = motif(m);
  const out = new Float32Array(d);
  for (let i = 0; i < d.length; i += 36) {
    const p = [0, 12, 24].map((k) => [d[i + k], d[i + k + 1], Math.max(0, d[i + k + 2])]),
      u = p[1].map((n, j) => n - p[0][j]),
      w = p[2].map((n, j) => n - p[0][j]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(...n) || 1;
    [0, 12, 24].forEach((k, j) => {
      out[i + k + 2] = p[j][2];
      for (let c = 0; c < 3; c++) out[i + k + 3 + c] = n[c] / l;
    });
  }
  return out;
});
const thing = once((kind) => {
  const s = shape(kind === 'mug' ? 61 : 62, kind === 'mug' ? 30 : 80);
  (kind === 'mug' ? mug : plant)(s);
  return finish(s, 0.35);
});
const hill = once(hillShape),
  plank = once(plankShape);

export { motif, relief, thing, hill, plank, QUILL };
