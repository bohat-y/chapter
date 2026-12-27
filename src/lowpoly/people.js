import {
  hex,
  mix,
  tones,
  SKIN,
  KNIT,
  CLOTH,
  HAIR,
  METAL,
  LEATHER,
  TWEED,
  CURLS,
  made,
  clamp,
  lerp,
  shape,
  keyOf,
  rounded,
  openness,
  settle,
  outward,
} from './shapes.js';

// The ten companions, carved from the same facets as the globe and the books.
// Units follow the ink drawings: the table's edge is y 0, the head sits around y 50.
const CY = 50,
  RX = 19.5,
  RY = 21,
  RZ = 18,
  FACE = 0.95;
const keyed = (v, list) => {
  let i = 0;
  while (i < list.length - 2 && v > list[i + 1][0]) i++;
  const [a, b] = [list[i], list[i + 1]];
  return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0])));
};
const calmer = (s, by = 0.14) => {
  const c = hex(s),
    g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return (
    '#' +
    c
      .map((v) =>
        Math.round(lerp(v, g, by) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
const near = (s, n = 0.12) =>
  tones(
    ...[1 - n, 1 + n].reverse().map(
      (k) =>
        '#' +
        hex(s)
          .map((c) =>
            Math.round(clamp(c * k) * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join(''),
    ),
  );
const jaw = (y) => (y < 0 ? 1 - 0.17 * Math.abs(y) ** 1.5 : 1);
const onFace = (x, y, lift = 0) => {
  const v = (y - CY) / RY,
    u = x / RX / jaw(v);
  return [x, y, RZ * FACE * Math.sqrt(Math.max(0, 1 - u * u - v * v)) + lift];
};
const hug = (a, y, k = 1, long = 1) => {
  const v = clamp(((y - CY) / (RY * k)) * (y < CY ? long : 1), -1, 1),
    r = Math.sqrt(1 - v * v);
  return [Math.sin(a) * RX * k * r, y, Math.cos(a) * RZ * k * r];
};
const PROFILE = {
  x: [
    [-1, 34],
    [8, 33.5],
    [16, 29.5],
    [21, 21],
    [25, 10.5],
    [30, 7.5],
  ],
  z: [
    [-1, 17],
    [8, 16.5],
    [16, 14],
    [21, 11],
    [25, 8.5],
    [30, 7],
  ],
};
const onBody = (a, y, k = 1, wide = 1) => [
  Math.sin(a) * keyed(y, PROFILE.x) * k * wide,
  y,
  Math.cos(a) * keyed(y, PROFILE.z) * k,
];

function carver(seed) {
  const s = shape(seed);
  const orb = (c, r, tone, { detail = 1, bump = 0.03, mould = (p) => p, vary = 0.04 } = {}) => {
    const g = (1 + Math.sqrt(5)) / 2,
      v = [
        [-1, g, 0],
        [1, g, 0],
        [-1, -g, 0],
        [1, -g, 0],
        [0, -1, g],
        [0, 1, g],
        [0, -1, -g],
        [0, 1, -g],
        [g, 0, -1],
        [g, 0, 1],
        [-g, 0, -1],
        [-g, 0, 1],
      ].map((p) => p.map((n) => n / Math.hypot(1, g)));
    let f = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ].map((t) => t.map((i) => v[i]));
    const mid = (a, b) => {
      const m = a.map((n, i) => n + b[i]),
        l = Math.hypot(...m);
      return m.map((n) => n / l);
    };
    for (let d = 0; d < detail; d++)
      f = f.flatMap(([a, b, c]) => {
        const x = mid(a, b),
          y = mid(b, c),
          z = mid(c, a);
        return [
          [a, x, z],
          [x, b, y],
          [z, y, c],
          [x, y, z],
        ];
      });
    const at = new Map(),
      put = (p) => {
        const key = p
          .map((n) => (n + 0).toFixed(3))
          .join()
          .replaceAll('-0.000', '0.000');
        if (!at.has(key)) {
          const k = 1 + (s.rnd() - 0.5) * 2 * bump,
            q = mould(p);
          at.set(key, [c[0] + q[0] * r[0] * k, c[1] + q[1] * r[1] * k, c[2] + q[2] * r[2] * k]);
        }
        return at.get(key);
      };
    for (const t of f) s.tri(...t.map(put), tone, vary);
  };
  // A piece of cloth or hair laid over something: at(u, v) gives its surface, its rims turn inwards so it always looks thick.
  const drape = (at, nu, nv, tone, { shut = false, rough = 0.5, into = [0, 44, 0], tuck = 0.2, vary = 0.05 } = {}) => {
    const g = Array.from({ length: nv + 1 }, (_, j) =>
      Array.from({ length: nu + 1 }, (_, i) => {
        const p = at(i / nu, j / nv),
          w = i && i < nu && j && j < nv ? rough : 0;
        return p.map((n) => n + (s.rnd() - 0.5) * 2 * w);
      }),
    );
    if (shut) for (const row of g) row[nu] = row[0];
    s.net(g, tone, vary);
    const inn = (p) => p.map((n, k) => (k === 1 ? n + (into[1] - n) * tuck * 0.3 : n + (into[k] - n) * tuck)),
      rim = (row) => s.net([row, row.map(inn)], tone, vary);
    rim(g[0]);
    rim(g[nv]);
    if (!shut) {
      rim(g.map((r) => r[0]));
      rim(g.map((r) => r[nu]));
    }
  };
  // A small flat thing bent along the face: brows, smiles.
  const strip = (points, wide, tone, lift = 0.7, onto = onFace) => {
    const up = points.map(([x, y], i) => {
      const w = wide * (i && i < points.length - 1 ? 0.5 : 0.22);
      return [onto(x, y + w, lift - 0.9), onto(x, y, lift), onto(x, y - w, lift - 0.9)];
    });
    s.net(up, tone, 0.02);
  };
  const loop3 = (c, r, thick, n, tone, flat = 99) => {
    const at = (k, j) => {
      const a = (k / n) * Math.PI * 2 + 0.39,
        b = (j / 4) * Math.PI * 2,
        q = r + Math.cos(b) * thick;
      return [
        c[0] + Math.cos(a) * q,
        c[1] + Math.min(flat + Math.cos(b) * thick, Math.sin(a) * q),
        c[2] + Math.sin(b) * thick,
      ];
    };
    s.net(
      Array.from({ length: 5 }, (_, j) => Array.from({ length: n + 1 }, (_, k) => at(k % n, j % 4))),
      tone,
      0.02,
    );
  };
  const plate = (points, tone, lift, high = 0.8) => {
    const p = points.map(([x, y]) => {
        const w = keyed(y, PROFILE.x),
          d = keyed(y, PROFILE.z);
        return [x, y, d * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) + lift];
      }),
      c = [0, 1, 2].map((k) => p.reduce((n, q) => n + q[k] / p.length, 0));
    c[2] += high;
    p.forEach((a, k) => s.tri(a, p[(k + 1) % p.length], c, tone, 0.03));
  };
  // Something long and round that follows a line: a sleeve, a finger, the bridge of a nose.
  const limb = (line, radii, tone, { n = 7, tall = 1, ends = true } = {}) => {
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = (a) => {
        const l = Math.hypot(...a) || 1;
        return a.map((v) => v / l);
      };
    let run = 0;
    const rows = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)],
        b = line[Math.min(line.length - 1, i + 1)],
        way = unit(b.map((v, k) => v - a[k])),
        side = unit(cross(way, [0, 1, 0.02])),
        up = cross(side, way);
      if (i) run += Math.hypot(...p.map((v, k) => v - line[i - 1][k]));
      return Array.from({ length: n + 1 }, (_, k) => {
        const t = ((k % n) / n) * Math.PI * 2 + 0.2;
        return [
          ...p.map((v, c) => v + (side[c] * Math.cos(t) + up[c] * Math.sin(t) * tall) * radii[i]),
          (k / n) * 6.28 * radii[0],
          run,
        ];
      });
    });
    s.net(rows, tone, 0.03);
    if (ends)
      for (const [row, tip, i] of [
        [rows[0], line[0], 0],
        [rows[rows.length - 1], line[line.length - 1], line.length - 1],
      ]) {
        const a = line[i ? i - 1 : 1],
          way = unit(tip.map((v, k) => v - a[k]));
        s.cap(row.slice(0, n), [...tip.map((v, k) => v + way[k] * radii[i] * 0.55), row[0][3], row[0][4]], tone);
      }
  };
  return { ...s, orb, drape, strip, loop3, plate, limb };
}
// Hair seen as arches from ear to ear, one behind the other: bobs, long hair, veils.
const arches = (rows) => (u, v) => {
  const j = Math.min(rows.length - 2, Math.floor(v * (rows.length - 1))),
    t = v * (rows.length - 1) - j,
    pick = (row) => {
      const side = u < 0.5 ? -1 : 1,
        q = Math.abs(u - 0.5) * 2 * (row.length - 1),
        i = Math.min(row.length - 2, Math.floor(q)),
        f = q - i,
        p = row[i].map((n, k) => lerp(n, row[i + 1][k], f));
      return [p[0] * side, p[1], p[2]];
    },
    a = pick(rows[j]),
    b = pick(rows[j + 1]);
  return a.map((n, k) => lerp(n, b[k], t));
};

const around = (r) => (p) => [Math.atan2(p[0], p[2]) * r, p[1]],
  cut = (a, b, stuff = CLOTH) => made(tones(a, b), stuff, around(24));
const WINE = cut('#8f4a45', '#6c3035'),
  GOLDEN = made(tones('#dcae58', '#c1903e'), METAL),
  GILT = cut('#dfb055', '#c39138'),
  LINEN = cut('#f4ecdb', '#e8dec8'),
  INKY = tones('#453830', '#302822'),
  PEARL = [
    [1.12, 1.12, 1.1],
    [1.12, 1.12, 1.1],
  ];
const LOOKS = {
  lewis: {
    name: 'Lewis',
    face: [0.99, 0.98],
    skin: '#eec5a3',
    cloth: '#8d6a45',
    wear: TWEED,
    hair: '#5b4634',
    head(c, h) {
      c.drape(
        (u, v) => {
          const a = lerp(1.02, Math.PI * 2 - 1.02, u),
            b = Math.min(a, Math.PI * 2 - a);
          return hug(
            a,
            lerp(
              keyed(b, [
                [1, 54],
                [1.35, 60.5],
                [1.8, 62.5],
                [3.2, 62],
              ]),
              keyed(b, [
                [1, 48],
                [1.35, 44],
                [1.8, 41],
                [3.2, 34],
              ]),
              v,
            ),
            1.035,
          );
        },
        14,
        3,
        h,
        { tuck: 0.1 },
      );
      {
        const briar = tones('#8a5636', '#6d422a'),
          x = 14.2,
          z = 21.4;
        c.limb(
          [
            [3.4, 37, 17.6],
            [7.6, 35.9, 19.8],
            [11, 33.6, 21],
            [x, 31.6, z],
          ],
          [0.62, 0.7, 0.85, 1.3],
          INKY,
          { n: 6 },
        );
        c.loop(c.ring(x, 31.2, z, 1.9, 9), c.ring(x, 34, z, 2.75, 9), briar);
        c.loop(c.ring(x, 34, z, 2.75, 9), c.ring(x, 38, z, 2.35, 9), briar);
        c.cap(c.ring(x, 31.2, z, 1.9, 9), [x, 30.4, z], briar);
        c.cap(c.ring(x, 38, z, 2.35, 9), [x, 36.9, z], INKY);
      }
    },
    body(c, cloth) {
      c.drape((u, v) => onBody((u * 2 - 1) * lerp(1.05, 0.04, v), lerp(26.5, 4, v), 1.12), 4, 3, LINEN, { rough: 0.1 });
      c.drape(
        (u, v) => {
          const y = lerp(23.5, 5, v),
            q = onBody((u * 2 - 1) * 0.12, y, 1.2);
          return [
            (u * 2 - 1) *
              keyed(v, [
                [0, 1.9],
                [0.15, 1.5],
                [0.75, 2.8],
                [1, 0.3],
              ]),
            y,
            q[2],
          ];
        },
        2,
        4,
        WINE,
        { rough: 0 },
      );
      for (const d of [-1, 1])
        c.drape(
          (u, v) => {
            const a = lerp(1.0, 0.02, v),
              y = lerp(26.5, 3, v);
            return onBody(d * (a + u * lerp(0.42, 0.16, v)), y, 1.17 + 0.02 * u);
          },
          2,
          4,
          made(near('#765636'), TWEED, around(24)),
          { rough: 0.15 },
        );
      c.plate(
        [
          [16.5, 15.2],
          [22.5, 14.2],
          [22, 17.6],
          [20, 16.6],
          [18.6, 18.6],
        ],
        LINEN,
        3.4,
        0.5,
      );
    },
  },
  perpetua: {
    name: 'Perpetua',
    curls: true,
    face: [0.95, 1],
    skin: '#a26d4c',
    cloth: '#b5653e',
    hair: '#3a2f29',
    brows: '#2e2621',
    head(c, h) {
      for (const [x, y, z, r] of [
        [0, 58, -11, 16],
        [-18, 51, -4, 8.5],
        [-20, 61, -3, 9],
        [-13.5, 70.5, -2, 9.5],
        [-1, 74.5, -2, 10.5],
        [11, 72, -2, 9.5],
        [19, 63, -3, 9],
        [18.5, 52, -4, 8.5],
        [-9, 67, 7.5, 6.5],
        [1, 69, 8.5, 6.5],
        [10.5, 66.5, 7.5, 6.5],
      ])
        c.lump(x, y, z, r, h);
      c.drape(
        (u, v) => hug(lerp(-1.75, 1.75, u), lerp(62.5, 58.6, v) - 1.6 * Math.abs(u - 0.5) * 2, 1.12),
        10,
        1,
        GILT,
      );
      for (const d of [-1, 1]) c.lump(d * 20.5, 40.5, 1, 2.5, GOLDEN);
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-1.75, 1.75, u),
            lerp(
              27,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 16.5],
                [0.6, 19],
                [1, 23],
              ]),
              v,
            ),
            1.1,
          ),
        12,
        2,
        GILT,
        { rough: 0.2 },
      );
    },
  },
  peter: {
    name: 'Peter',
    skin: '#e0ab86',
    cloth: '#56708a',
    hair: '#ece6dc',
    brows: '#efe9df',
    beard: 18,
    mouth: 35,
    lip: '#7a4a3c',
    head(c, h) {
      c.drape(
        (u, v) => {
          const a = lerp(1.02, Math.PI * 2 - 1.02, u),
            b = Math.min(a, Math.PI * 2 - a);
          return hug(
            a,
            lerp(
              keyed(b, [
                [1, 55],
                [1.35, 61.5],
                [1.8, 63.5],
                [3.2, 63],
              ]),
              keyed(b, [
                [1, 47],
                [1.35, 43],
                [1.8, 40],
                [3.2, 34],
              ]),
              v,
            ),
            1.05,
          );
        },
        14,
        3,
        h,
        { tuck: 0.1 },
      );
    },
    body(c) {
      c.drape(
        (u, v) => onBody(lerp(-1.62, lerp(0.05, -0.5, v), u), lerp(27, 0, v), 1.1),
        5,
        4,
        cut('#c09c6c', '#9a7a50'),
        { rough: 0.25 },
      );
      c.loop3([9.5, 6, 18.4], 2.9, 0.95, 7, GOLDEN);
      c.box(12, 22.5, 5.2, 7, 16.6, 18.2, GOLDEN);
      c.box(18.6, 20, 2.6, 5.4, 16.6, 18, GOLDEN);
      c.box(21.2, 22.6, 2.9, 5.4, 16.4, 17.8, GOLDEN);
    },
  },
  dorothy: {
    name: 'Dorothy',
    folded: true,
    face: [0.97, 1],
    skin: '#f2cdae',
    cloth: '#4f6f5c',
    wear: KNIT,
    hair: '#7a5238',
    glasses: true,
    head(c, h) {
      const rows = [
        [
          [0, 70, 12.5],
          [9, 67, 12.5],
          [16, 57, 10.5],
          [18.5, 45, 9.5],
          [18, 32.5, 9.5],
        ],
        [
          [0, 74.5, 5],
          [12, 71, 5],
          [21, 58, 5],
          [24, 44, 5],
          [22.5, 31, 5.5],
        ],
        [
          [0, 75, -5],
          [13, 71, -5],
          [22, 58, -6],
          [25, 44, -6],
          [23, 30.5, -5],
        ],
        [
          [0, 68, -16],
          [10, 65, -16],
          [17, 56, -17],
          [19, 44, -17],
          [18, 31, -15],
        ],
        [
          [0, 56, -20.5],
          [5, 55, -20.5],
          [8, 50, -20.5],
          [9, 42, -20],
          [9, 32, -18],
        ],
        [
          [0, 56, -21],
          [0, 54, -21],
          [0, 49, -21],
          [0, 42, -20.5],
          [0, 32, -18],
        ],
      ];
      c.drape(arches(rows), 14, 10, h, { tuck: 0.14, rough: 0.9, vary: 0.08 });
      c.drape(
        (u, v) => {
          const a = lerp(-0.95, 0.98, u);
          return hug(
            a,
            lerp(
              71.5,
              keyed(u, [
                [0, 52],
                [0.28, 58],
                [0.62, 62.5],
                [1, 53],
              ]),
              v,
            ),
            1.09,
          );
        },
        8,
        3,
        h,
        { tuck: 0.1 },
      );
    },
    body(c) {
      for (const d of [-1, 1])
        c.drape(
          (u, v) => {
            const a = lerp(0.85, 0, v),
              y = lerp(27, 5.5, v);
            return onBody(d * (a + u * lerp(0.44, 0.26, v)), y - u * lerp(0, 1.5, v), 1.1);
          },
          3,
          5,
          LINEN,
          { rough: 0.15 },
        );
    },
  },
  augustine: {
    name: 'Augustine',
    curls: true,
    face: [0.95, 1.04],
    skin: '#bf8b62',
    cloth: '#b08a3c',
    hair: '#3a2f29',
    brows: '#2e2621',
    beard: 24,
    mouth: 34.8,
    lip: '#b0705f',
    head(c, h) {
      for (const [x, y, z, r] of [
        [0, 59, -8, 17.5],
        [-12.5, 67.5, 1, 8.5],
        [-1, 72, 2, 10],
        [11.5, 68.5, 1, 9],
        [-16.5, 58, 0, 6.5],
        [16.5, 58, 0, 6.5],
        [-6.5, 68.5, 8, 6.5],
        [6, 68.5, 8, 6.5],
      ])
        c.lump(x, y, z, r, h);
    },
    body(c) {
      c.drape(
        (u, v) => {
          const b = Math.abs(u - 0.5) * 2;
          return onBody(
            lerp(-1.35, 1.35, u),
            lerp(
              keyed(b, [
                [0, 14.5],
                [0.5, 17],
                [1, 22],
              ]),
              keyed(b, [
                [0, 8],
                [0.5, 10.5],
                [1, 15],
              ]),
              v,
            ),
            1.1,
          );
        },
        12,
        2,
        LINEN,
        { rough: 0.2 },
      );
      c.box(-0.9, 0.9, 12.4, 19, 18, 19.4, WINE);
      c.box(-2.8, 2.8, 15.6, 17.1, 18, 19.4, WINE);
      c.box(-11.5, 11.5, -4, 9.6, 17, 20.6, made(tones('#55775f', '#46654f'), LEATHER));
      c.box(-10.7, 10.7, 9.6, 10.7, 17.6, 20.1, LINEN);
      c.box(-6.5, 6.5, 5.4, 6.3, 20.5, 20.9, GOLDEN);
    },
  },
  corrie: {
    name: 'Corrie',
    folded: true,
    skin: '#efc9ab',
    cloth: '#7d8791',
    wear: KNIT,
    hair: '#ddd6ca',
    brows: '#a39b8e',
    glasses: true,
    halfMoons: true,
    head(c, h) {
      c.lump(0, 78, -3, 8.6, h);
      c.drape(
        (u, v) => {
          const a = lerp(-Math.PI, Math.PI, u),
            b = Math.abs(a);
          return hug(
            a,
            lerp(
              CY + RY * 1.1,
              keyed(b, [
                [0, 63.5],
                [0.5, 61],
                [0.95, 55],
                [1.3, 47],
                [1.7, 42],
                [3.2, 34],
              ]),
              v,
            ),
            1.1,
          );
        },
        14,
        5,
        h,
        { shut: true },
      );
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-1.9, 1.9, u),
            lerp(
              28,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 13.5],
                [0.55, 16.5],
                [1, 22],
              ]),
              v,
            ),
            1.1,
          ),
        10,
        2,
        cut('#86708f', '#695572', KNIT),
      );
      c.orb([0, 13.4, 18.6], [2.3, 2.3, 1.2], GOLDEN, { bump: 0 });
      c.orb([0, 13.4, 19.6], [1.1, 1.1, 0.7], tones('#a9574c', '#8a4145'), { bump: 0 });
    },
  },
  chesterton: {
    name: 'Chesterton',
    face: [1.08, 1.03],
    skin: '#f0c9a6',
    cloth: '#8a4145',
    wear: KNIT,
    hair: '#6c503b',
    glasses: true,
    wide: 1.1,
    mouth: 0,
    head(c, h) {
      c.drape(
        (u, v) => {
          const a = lerp(-Math.PI, Math.PI, u),
            b = Math.abs(a);
          return hug(
            a,
            lerp(
              CY + RY * 1.16,
              b < 0.95
                ? keyed(a, [
                    [-0.95, 55],
                    [-0.55, 61.5],
                    [-0.2, 65],
                    [0.1, 61],
                    [0.55, 60.5],
                    [0.95, 55],
                  ])
                : keyed(b, [
                    [0.95, 55],
                    [1.25, 47],
                    [1.6, 43],
                    [3.2, 34],
                  ]),
              v,
            ),
            1.13,
          );
        },
        14,
        5,
        h,
        { shut: true, rough: 0.9 },
      );
      for (const d of [-1, 1])
        c.limb(
          [
            [d * 0.3, 38.9, 18.9],
            [d * 3.6, 38.6, 19.5],
            [d * 7.4, 36.8, 18.2],
            [d * 10.8, 35.5, 15.6],
            [d * 13.6, 37, 12.8],
          ],
          [1.5, 2.7, 2.4, 1.6, 0.5],
          made(near('#5a4130', 0.1), HAIR),
          { n: 8 },
        );
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-1.95, 1.95, u),
            lerp(
              28,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 19],
                [1, 21.5],
              ]),
              v,
            ),
            1.12,
          ),
        10,
        1,
        cut('#7b3a3f', '#5e2b31'),
      );
      c.plate(
        [
          [-6.5, 23],
          [0, 20.6],
          [6.5, 23],
          [6, 18.5],
          [0, 19.8],
          [-6, 18.5],
        ].reverse(),
        GILT,
        2.6,
        1,
      );
    },
  },
  monica: {
    name: 'Monica',
    folded: true,
    face: [0.94, 0.98],
    skin: '#c69468',
    cloth: '#75617c',
    hair: '#4f4744',
    head(c, h) {
      const veil = [
        [
          [0, 69, 13.5],
          [10, 65.5, 13],
          [17.5, 55, 10.5],
          [20.5, 38, 10.5],
          [27.5, 19, 13],
        ],
        [
          [0, 75.5, 5],
          [13, 71.5, 5],
          [22.5, 58, 4.5],
          [25.5, 39, 5],
          [33.5, 15.5, 7],
        ],
        [
          [0, 76, -6],
          [14, 72, -6],
          [23.5, 58, -6],
          [26.5, 39, -6],
          [35, 13.5, -3],
        ],
        [
          [0, 69, -17],
          [11, 66, -17],
          [18, 56, -18],
          [21, 40, -17],
          [23, 15, -14],
        ],
        [
          [0, 56, -21],
          [6, 55, -21],
          [9, 50, -21],
          [11, 38, -20],
          [12, 15, -17],
        ],
        [
          [0, 56, -21.5],
          [0, 54, -21.5],
          [0, 49, -21.5],
          [0, 38, -20.5],
          [0, 15, -17],
        ],
      ];
      c.drape(arches(veil), 16, 10, made(tones('#e6d3ab', '#d0b98d'), CLOTH), { tuck: 0.12 });
      c.drape(
        (u, v) => {
          const a = lerp(-1.1, 1.1, u);
          return hug(
            a,
            lerp(
              70.5,
              keyed(Math.abs(a), [
                [0, 64.5],
                [0.5, 62.5],
                [1.1, 50],
              ]),
              v,
            ),
            1.05,
          );
        },
        8,
        2,
        h,
        { tuck: 0.1 },
      );
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-2.1, 2.1, u),
            lerp(
              28,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 7.5],
                [0.5, 9],
                [1, 15],
              ]),
              v,
            ),
            1.13,
          ),
        10,
        3,
        cut('#f1e4c8', '#dccba6'),
        { rough: 0.3 },
      );
    },
  },
  francis: {
    name: 'Francis',
    folded: true,
    skin: '#e6b590',
    cloth: '#94714f',
    wear: TWEED,
    hair: '#54392a',
    beard: 25,
    mouth: 34.8,
    lip: '#c08a6c',
    head(c, h) {
      c.drape(
        (u, v) => {
          const a = lerp(-Math.PI, Math.PI, u),
            b = Math.abs(a);
          return hug(
            a,
            lerp(
              keyed(b, [
                [0, 60.6],
                [0.8, 61],
                [1.4, 61.4],
                [3.2, 62],
              ]) + (Math.round(u * 16) % 2 ? 1.6 : -0.6),
              keyed(b, [
                [0, 57.4],
                [0.55, 57],
                [0.9, 54],
                [1.2, 48],
                [1.5, 43],
                [3.2, 34],
              ]) + (Math.round(u * 16) % 2 ? 0.9 : -0.9),
              v,
            ),
            1.06,
          );
        },
        16,
        3,
        h,
        { shut: true, tuck: 0.24 },
      );
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-2.2, 2.2, u),
            lerp(
              28,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 12.5],
                [0.6, 14.5],
                [1, 20],
              ]),
              v,
            ),
            1.14,
          ),
        10,
        2,
        cut('#7a593d', '#604531'),
      );
      const B = tones('#a3bac6', '#7d98a8');
      c.orb([24, 25.6, 6], [6, 4.5, 4.4], B, { detail: 0, bump: 0.05 });
      c.orb([29, 30.6, 7.2], [3.9, 3.7, 3.5], B, { detail: 0, bump: 0.05 });
      c.cone(0, 0, 0, 0, 0, 3, B);
      c.tri([32.2, 31.6, 7.4], [32, 29.4, 8.4], [36.2, 30.2, 8.2], GOLDEN);
      c.tri([32.2, 31.6, 7.4], [36.2, 30.2, 8.2], [32, 29.4, 6.4], GOLDEN);
      c.gem(
        [
          [20, 27.6],
          [12.5, 24.4],
          [13.6, 22.2],
          [21, 23],
        ].reverse(),
        1.2,
        tones('#8ba5b3', '#6b8797'),
        6,
      );
      c.orb([30.4, 31.8, 10.2], [0.8, 0.8, 0.6], INKY, { detail: 0 });
    },
  },
  mary: {
    name: 'Mary',
    face: [0.95, 1],
    skin: '#e8b791',
    cloth: '#5f8791',
    wear: KNIT,
    hair: '#ab5d3e',
    brows: '#7a4029',
    head(c, h) {
      const rows = [
        [
          [0, 68, 14.5],
          [7, 64.5, 14.6],
          [15.5, 55, 12],
          [18, 42, 11.5],
          [15.5, 12, 15.5],
        ],
        [
          [0, 74, 6],
          [12, 70.5, 6],
          [21.5, 57, 6],
          [24, 40, 6.5],
          [22, 9, 11],
        ],
        [
          [0, 75, -5],
          [13, 71, -5],
          [22.5, 57, -5],
          [25.5, 40, -5],
          [25, 9, -1],
        ],
        [
          [0, 68, -16],
          [10, 65, -16],
          [17.5, 56, -17],
          [20, 40, -16],
          [21, 14, -12],
        ],
        [
          [0, 56, -20.5],
          [5, 55, -20.5],
          [8, 50, -20.5],
          [10, 38, -19],
          [11, 14, -15],
        ],
        [
          [0, 56, -21],
          [0, 54, -21],
          [0, 49, -21],
          [0, 38, -19.5],
          [0, 14, -15],
        ],
      ];
      c.drape(arches(rows), 18, 10, h, { tuck: 0.12, rough: 0.9, vary: 0.08 });
    },
    body(c) {
      c.drape(
        (u, v) =>
          onBody(
            lerp(-1.3, 1.3, u),
            lerp(
              24.5,
              keyed(Math.abs(u - 0.5) * 2, [
                [0, 19],
                [1, 23],
              ]),
              v,
            ),
            1.06,
          ),
        8,
        1,
        cut('#79a0a8', '#58808a', KNIT),
      );
    },
  },
};
// Warm cheeks, ears and nose: colour laid on the skin, not cut into it.
function blush(d, skin, much) {
  const pink = [Math.min(1, skin[0] * 1.02), skin[1] * 0.74, skin[2] * 0.7];
  for (let i = 0; i < d.length; i += 12)
    if (d[i + 11] === SKIN) {
      const [x, y, z] = [d[i], d[i + 1], d[i + 2]],
        a = Math.exp(-(((Math.abs(x) - 11) / 4.6) ** 2 + ((y - 42.5) / 4) ** 2)) * (z > 6 ? 1 : 0),
        b = Math.exp(-((x / 2.6) ** 2 + ((y - 43.6) / 2.4) ** 2)) * (z > 18 ? 0.8 : 0),
        e = Math.abs(x) > 19.2 ? 0.55 : 0,
        k = Math.min(1, a + b + e) * much;
      for (let c = 0; c < 3; c++) d[i + 6 + c] = lerp(d[i + 6 + c], pink[c], k);
    }
  return d;
}
const PARTS = ['body', 'head', 'hands'],
  MIDDLE = {
    body: (c) => [0, clamp(c[1], 4, 24), 0],
    head: (c) => [0, clamp(c[1], 40, 58), 0],
    hands: (c) => [c[0], 0, 17],
  };
function carve(key, seed, shade) {
  const L = LOOKS[key],
    skin = made(near(calmer(L.skin, 0.08), 0.02), SKIN),
    hair = made(near(L.hair, 0.13), L.curls ? CURLS : HAIR, L.curls ? undefined : around(19)),
    sides = made(near(L.hair, 0.13), HAIR, around(19)),
    cloth = made(near(L.cloth, 0.09), L.wear || CLOTH, around(24)),
    parts = {},
    sunk = (x, y, z) =>
      z > 0 ? 1 - 0.05 * Math.exp(-(((Math.abs(x) * RX - 7.4) / 4.4) ** 2 + ((y * RY + 1.6) / 4) ** 2)) : 1;
  {
    const c = carver(seed);
    c.orb([0, CY, 0], [RX, RY, RZ], skin, {
      detail: 2,
      mould: ([x, y, z]) => [x * jaw(y), y, z * (z > 0 ? FACE : 1) * sunk(x, y, z)],
      bump: 0.006,
      vary: 0.02,
    });
    for (const d of [-1, 1])
      if (!['monica', 'dorothy', 'mary'].includes(key)) {
        c.orb([d * 19.4, 48, -0.5], [3.2, 5.2, 3.2], skin, { bump: 0.01 });
        c.orb(
          [d * 20.6, 48.2, 1.4],
          [1.5, 3, 1.4],
          made(
            skin.map((t) => t.map((v, k) => v * [0.86, 0.72, 0.68][k])),
            SKIN,
          ),
          { bump: 0 },
        );
      }
    c.limb(
      [
        [0, 51, 16.4],
        [0, 47.4, 17.9],
        [0, 44.6, 18.9],
      ],
      [1, 1.5, 2.1],
      skin,
      { n: 8, ends: false },
    );
    c.orb([0, 43.9, 18.7], [2.75, 2.2, 2.3], skin, { bump: 0 });
    if (L.beard) {
      const lo = L.beard;
      c.drape(
        (u, v) => {
          const a = lerp(-1.72, 1.72, u),
            b = Math.abs(a);
          const y = lerp(
              keyed(b, [
                [0, 40.4],
                [0.3, 40],
                [0.62, 36.5],
                [1.0, 36],
                [1.35, 43],
                [1.72, 55],
              ]),
              keyed(b, [
                [0, lo],
                [0.5, lo + 1.5],
                [1.1, lo + 8],
                [1.45, 38],
                [1.72, 45],
              ]),
              v,
            ),
            q = hug(a, y, 1.05 + 0.08 * Math.sin(Math.PI * Math.min(1, v * 0.8)), 0.76);
          return [q[0] * lerp(1, jaw((y - CY) / RY), 0.9), y, q[2]];
        },
        14,
        4,
        sides,
        { tuck: 0.42, rough: 0.4 },
      );
    }
    const brow = made(near(L.brows || L.hair, 0.05), HAIR, (p) => [p[1] * 2, p[0]]),
      heavy = key === 'peter' ? 3.2 : 2.1;
    for (const d of [-1, 1])
      c.strip(
        [
          [d * 2.9, 54.4],
          [d * 6.4, 55.9],
          [d * 11, 54.2],
        ],
        heavy,
        brow,
        1.1,
      );
    L.head(c, hair);
    if (L.mouth !== 0) {
      const y = L.mouth || 36.6,
        onBeard = (x, y, lift) => {
          const q = hug(Math.asin(clamp(x / 17, -1, 1)), y, 1.12, 0.76);
          return [x, y, q[2] + lift];
        };
      c.strip(
        L.beard
          ? [
              [-4.6, y + 0.8],
              [-1.8, y - 0.3],
              [1.8, y - 0.3],
              [4.6, y + 0.8],
            ]
          : [
              [-5, y + 1.5],
              [-2.7, y + 0.1],
              [0, y - 0.5],
              [2.7, y + 0.1],
              [5, y + 1.5],
            ],
        L.beard ? 1.6 : 1.35,
        near(L.lip || '#7a3f38', 0.03),
        1,
        L.beard ? onBeard : onFace,
      );
    }
    const G = L.halfMoons ? 45.4 : 48,
      flat = L.halfMoons ? 1.4 : 99;
    if (L.glasses) {
      for (const d of [-1, 1]) {
        c.loop3([d * 7.2, G, 18.4], 5.6, 0.62, 12, INKY, flat);
        const P = [d * 12.8, G + 0.9, 18],
          Q = [d * 20.2, 48.9, 0.5],
          th = 0.65,
          end = ([x, y, z]) => [
            [x, y + th, z + th * 0.6],
            [x + d * th, y, z + th],
            [x, y - th, z - th * 0.6],
            [x - d * th, y, z - th],
          ];
        c.loop(end(P), end(Q), INKY);
      }
      c.box(-1.9, 1.9, G + 0.4, G + 1.6, 18, 19.2, INKY);
    }
    if (L.glasses) {
      const l = carver(seed + 60),
        glint = PEARL;
      for (const d of [-1, 1]) {
        const g = l.ring(0, 0, 0, 5.2, 10).map(([x, , z]) => [d * 7.2 + x, G + Math.min(flat, z), 17.6]);
        l.cap(
          g,
          [d * 7.2, G - (L.halfMoons ? 2 : 0), 17.9],
          skin.map((t) => mix(t, [1, 0.99, 0.95], 0.5)),
        );
        for (const [p, q] of [
          [-3.1, 1.1],
          [-1.4, 0.5],
        ]) {
          const x = d * 7.2 + p,
            y = G + (L.halfMoons ? -3.4 : 0.4);
          l.tri([x, y, 18.3], [x + q, y, 18.3], [x + q + 2.2, y + 3.2, 18.3], glint);
          l.tri([x, y, 18.3], [x + q + 2.2, y + 3.2, 18.3], [x + 2.2, y + 3.2, 18.3], glint);
        }
      }
      parts.glass = l.done();
    }
    parts.head = blush(outward(c.done(), MIDDLE.head), skin[0], L.skin < '#c' || 'ab'.includes(L.skin[1]) ? 0.4 : 0.55);
  }
  {
    const c = carver(seed + 40),
      z = L.glasses ? 18.9 : 16.8;
    for (const d of [-1, 1]) {
      c.orb([d * 7.1, 0, z], [2.3, 2.5, 1.1], INKY, { bump: 0, vary: 0.02 });
      c.orb([d * 7.1 - 0.75, 0.95, z + 1.05], [0.72, 0.72, 0.4], PEARL, { bump: 0 });
    }
    parts.eyes = rounded(c.done());
  }
  {
    const c = carver(seed + 80),
      ys = [-1, 6, 12, 17, 21, 24.5];
    c.limb(
      [
        [0, 17, 0],
        [0, 26, 0.3],
        [0, 35, 0.8],
      ],
      [8.6, 7.1, 7.2],
      skin,
      { n: 10, ends: false },
    );
    c.drape(
      (u, v) => {
        const q = v * (ys.length - 1),
          j = Math.min(ys.length - 2, Math.floor(q));
        return onBody(u * Math.PI * 2 - Math.PI, lerp(ys[j], ys[j + 1], q - j), 1, L.wide || 1);
      },
      16,
      6,
      cloth,
      { shut: true, tuck: 0.4, into: [0, 0, 0], rough: 0.3 },
    );
    L.body(c, cloth);
    parts.body = outward(c.done(), MIDDLE.body);
  }
  // Forearms resting on the edge, the hands folded or lying side by side.
  {
    const c = carver(seed + 120),
      cuff = made(
        cloth.map((t) => t.map((v) => v * 0.9)),
        cloth.stuff,
        cloth.uv,
      ),
      book = key === 'augustine',
      wide = L.wide || 1;
    for (const d of [-1, 1]) {
      const f = L.folded,
        over = f && d > 0 ? 1.7 : 0,
        wrist = book ? [d * 15.4, 0.8, 21.5] : f ? [d * 9.6, -0.6 + over, 22] : [d * 12.4, 0.1, 21.6];
      c.limb(
        [[d * 29 * wide, 3.4, 8], [d * 24.5 * wide, 0.7, 14.5], [d * 18.4, -0.1 + over * 0.5, 19.4], wrist],
        [5.6, 5.3, 4.5, 3.7],
        cloth,
        { n: 9, tall: 0.9 },
      );
      const w = (t) => wrist.map((v, k) => v + ([d * 17, -0.2 + over * 0.7, 20.4][k] - v) * t);
      c.limb([w(-0.1), w(0.32)], [4.15, 4.3], cuff, { n: 9, tall: 0.9 });
      const palm = [wrist[0] - d * 4.4, wrist[1] - 0.3, 22.9];
      c.orb(palm, [4.2, 2.9, 3], skin, { bump: 0.01 });
      const reach = book ? 3.6 : 6.4;
      for (let k = 0; k < 3; k++) {
        const y = palm[1] + 1.35 - k * 1.55,
          z = palm[2] + 0.9 + Math.sin((k + 0.6) * 0.95) * 1.1,
          x = palm[0] - d * 1.6;
        c.limb(
          [
            [x, y, z],
            [x - d * reach * 0.5, y + 0.1, z + 0.6],
            [x - d * (reach - Math.abs(k - 0.8) * 0.9), y - 0.5, z + 0.1],
          ],
          [1.6, 1.55, 1.2],
          skin,
          { n: 8 },
        );
      }
      c.limb(
        [
          [palm[0] + d * 0.6, palm[1] + 2, palm[2] + 0.4],
          [palm[0] - d * 2.3, palm[1] + 3.3, palm[2] + 1.2],
          [palm[0] - d * 4.4, palm[1] + 3.1, palm[2] + 1.3],
        ],
        [1.4, 1.25, 1.05],
        skin,
        { n: 6 },
      );
    }
    parts.hands = outward(c.done(), (p) => {
      const x = Math.abs(p[0]);
      return [p[0], x > 15 ? 0.6 : 0, x > 26 ? 11 : x > 20 ? 16 : x > 14 ? 20 : 22.6];
    });
  }
  // Nobody has quite the same face: some are long, some are broad.
  if (L.face)
    for (const part of ['head', 'eyes', 'glass']) {
      const d = parts[part] || [],
        [fx, fy] = L.face;
      for (let i = 0; i < d.length; i += 12) {
        d[i] *= fx;
        if (part !== 'eyes') d[i + 1] = CY + (d[i + 1] - CY) * fy;
      }
    }
  for (const part of PARTS) rounded(parts[part]);
  // Hollows were measured beforehand, everything together: under the chin, between the fingers, behind the lapels.
  if (shade) {
    let at = 0;
    for (const part of PARTS) at += settlePart(parts[part], shade, at, part === 'hands' ? 0.55 : 0.75);
  }
  return parts;
}
const settlePart = (d, shade, from, deep) => {
  const seen = new Set();
  for (let i = 0; i < d.length; i += 12) seen.add(keyOf(d, i));
  settle(
    d,
    Array.from({ length: seen.size }, (_, i) => (shade.charCodeAt(from + i) - 48) / 60),
    deep,
  );
  return seen.size;
};
// Run once while building the page: one letter for each corner.
function measure(key, seed) {
  const parts = carve(key, seed);
  const all = PARTS.map((p) => parts[p]),
    one = new Float32Array(all.reduce((n, d) => n + d.length, 0));
  let n = 0;
  for (const d of all) {
    one.set(d, n);
    n += d.length;
  }
  const open = openness(one, 13, 48),
    keys = new Map();
  {
    let i = 0;
    for (let k = 0; k < one.length; k += 12) {
      const id = keyOf(one, k);
      if (!keys.has(id)) keys.set(id, open[i++]);
    }
  }
  return all
    .map((d) => {
      const seen = new Set();
      let out = '';
      for (let i = 0; i < d.length; i += 12) {
        const id = keyOf(d, i);
        if (!seen.has(id)) {
          seen.add(id);
          out += String.fromCharCode(48 + Math.round(clamp(keys.get(id)) * 60));
        }
      }
      return out;
    })
    .join('');
}

export { LOOKS, carve, measure };
