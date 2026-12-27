// The instrument that holds the globe: brass rings one inside the other, each turning on the
// next, and a turned wooden foot with a train of wheels on it. Measured in globes: its radius is 1.
import { tones, METAL, TIMBER, PLAIN, made, shape } from './lowpoly/shapes.js';

const BRASS = made(tones('#dcb25e', '#c2934a'), METAL);
const DEEP = made(tones('#b98a3f', '#a0742f'), METAL);
const MARK = made(tones('#6a4a22', '#5d3f1c'), PLAIN);
const WALNUT = made(tones('#9a6a41', '#875937'), TIMBER);
const SUN = made(tones('#f6c945', '#e9a92c'), METAL);
const FINE = 150; // pixels in a globe's radius, for the grain of the wood and the brass

const TAU = Math.PI * 2;
// A flat ring facing you, `wide` from its inner to its outer edge.
function band(s, inner, outer, thick, n, tone, turned = (p) => p) {
  const cut = (k) => {
    const a = (k / n) * TAU,
      x = Math.sin(a),
      y = Math.cos(a),
      z = thick / 2,
      b = 0.012;
    return [
      [inner, z],
      [outer - b, z],
      [outer, z - b],
      [outer, b - z],
      [outer - b, -z],
      [inner, -z],
    ].map(([r, d]) => turned([x * r, y * r, d]));
  };
  for (let k = 0; k < n; k++) s.loop(cut(k), cut(k + 1), tone);
}
// Lines cut into the front of a ring, longer every third one.
function marks(s, inner, outer, z, n) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU,
      long = k % 3 ? 0.42 : 0.74,
      w = k % 3 ? 0.0045 : 0.007;
    const at = (r, side) => [Math.sin(a) * r + Math.cos(a) * w * side, Math.cos(a) * r - Math.sin(a) * w * side, z];
    const far = outer - 0.014,
      near = far - (outer - inner) * long;
    s.tri(at(near, -1), at(near, 1), at(far, 1), MARK);
    s.tri(at(near, -1), at(far, 1), at(far, -1), MARK);
  }
}
// Something turned on a lathe: [radius, height] from bottom to top.
function lathe(s, profile, n, tone, x = 0, z = 0) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0, t] = profile[i],
      [r1, y1] = profile[i + 1];
    s.loop(s.ring(x, y0, z, r0, n), s.ring(x, y1, z, r1, n), t ?? tone);
  }
  const [r, y] = profile.at(-1);
  if (r > 0.001) s.cap(s.ring(x, y, z, r, n), [x, y, z], tone);
}
const sideways = ([x, y, z]) => [y, x, z];
// A short bar along x.
function bar(s, x0, x1, r, n, tone) {
  const ring = (x) => s.ring(0, x, 0, r, n).map(sideways);
  s.loop(ring(x0), ring(x1), tone);
  s.cap(ring(x0), [x0, 0, 0], tone);
  s.cap(ring(x1), [x1, 0, 0], tone);
}

// The ring that holds the poles, and tips with them.
export function meridian() {
  const s = shape(5, FINE);
  band(s, 1.08, 1.135, 0.05, 96, BRASS);
  marks(s, 1.08, 1.135, 0.0275, 72);
  for (const up of [1, -1]) {
    lathe(
      s,
      [
        [0.022, up * 0.98],
        [0.022, up * 1.08],
      ],
      8,
      DEEP,
    );
    lathe(
      s,
      [
        [0.045, up * 1.13],
        [0.045, up * 1.155],
        [0.03, up * 1.175],
        [0.002, up * 1.188],
      ],
      10,
      DEEP,
    );
  }
  // It hangs on these two.
  bar(s, 1.13, 1.21, 0.026, 10, DEEP);
  bar(s, -1.21, -1.13, 0.026, 10, DEEP);
  return s.done(true);
}
// The ring around that one, which turns on the foot.
export function cradle() {
  const s = shape(9, FINE);
  band(s, 1.193, 1.258, 0.075, 104, BRASS);
  for (const side of [1, -1]) {
    bar(s, side * 1.25, side * 1.275, 0.05, 12, DEEP);
    s.lump(side * 1.29, 0, 0, 0.036, SUN);
  }
  lathe(
    s,
    [
      [0.06, -1.34],
      [0.06, -1.29],
      [0.1, -1.262],
      [0.06, -1.24],
    ],
    14,
    DEEP,
  );
  s.lump(0, 1.295, 0, 0.046, SUN);
  lathe(
    s,
    [
      [0.03, 1.25],
      [0.022, 1.27],
    ],
    10,
    DEEP,
  );
  return s.done(true);
}
// The sun's yearly path, a thin hoop that travels with the ground under it. The small sun is where
// it is noon now; `later` is a place further along the path, which gives the hoop its tilt.
export function hoop(sun, later) {
  const s = shape(13, FINE);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const up = cross(sun, later),
    l = Math.hypot(...up),
    n = up.map((v) => v / l),
    side = cross(n, sun);
  const lay = ([x, y, z]) => [0, 1, 2].map((k) => sun[k] * y + side[k] * x + n[k] * z);
  band(s, 1.035, 1.05, 0.03, 84, BRASS, lay);
  const middle = sun.map((v) => v * 1.055);
  s.lump(...middle, 0.055, SUN);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU,
      out = side.map((v, i) => v * Math.cos(a) + n[i] * Math.sin(a)),
      across = cross(sun, out);
    const p = (r, w, h) => middle.map((v, i) => v + out[i] * r + across[i] * w + sun[i] * h);
    s.cap([p(0.064, -0.016, 0), p(0.064, 0, -0.014), p(0.064, 0.016, 0), p(0.064, 0, 0.014)], p(0.118, 0, 0), SUN);
  }
  return s.done(true);
}
// Where the foot stands, and how far below the globe's middle its front edge is seen.
export const FLOOR = -1.84;
export const REACH = 2.24;
const DECK = FLOOR + 0.105;
export function foot() {
  const s = shape(21, FINE),
    at = (list) => list.map(([r, y, t]) => [r, FLOOR + y, t]);
  lathe(
    s,
    at([
      [0.54, 0],
      [0.56, 0.025],
      [0.56, 0.055],
      [0.535, 0.075],
    ]),
    32,
    WALNUT,
  );
  lathe(
    s,
    at([
      [0.535, 0.075, BRASS],
      [0.535, 0.1, BRASS],
      [0.495, 0.112, BRASS],
      [0.49, 0.105, WALNUT],
      [0.1, 0.105, BRASS],
      [0.1, 0.17, BRASS],
      [0.075, 0.185, WALNUT],
      [0.095, 0.24, WALNUT],
      [0.12, 0.29, WALNUT],
      [0.13, 0.32, WALNUT],
      [0.105, 0.36, WALNUT],
      [0.07, 0.385, BRASS],
      [0.11, 0.4, BRASS],
      [0.11, 0.425, BRASS],
      [0.075, 0.44, BRASS],
      [0.05, 0.46, DEEP],
      [0.05, 0.52, DEEP],
    ]),
    32,
    WALNUT,
  );
  return s.done(true);
}
// The wheels on the foot: a big one around the stem and two that it drives. `turned(angle)` says
// where each of them is when the big one has turned that far, so their teeth always meet.
const TRAIN = [
  { teeth: 34, r: 0.285, seed: 3 },
  { teeth: 14, r: 0.117, seed: 4, way: 2.52 },
  { teeth: 11, r: 0.092, seed: 6, way: -2.36 },
];
export function train() {
  const [big] = TRAIN,
    step = TAU / big.teeth;
  return TRAIN.map(({ teeth, r, seed, way }) => {
    const mine = TAU / teeth,
      apart = way ? (big.r + r) * 0.95 : 0;
    return {
      shape: wheel(teeth, r, seed),
      x: Math.sin(way ?? 0) * apart,
      y: DECK + 0.028,
      z: -Math.cos(way ?? 0) * apart,
      turned: (angle) => (way ? mine * (1.08 - (way + angle) / step) - way - Math.PI : angle),
    };
  });
}
// The table it stands on: boards, from the wall to `front`.
const BACK = -1.05;
export function table(wide, front) {
  const s = shape(33, FINE),
    x = (u) => (u - 0.5) * wide,
    n = Math.round(Math.min(wide * 2.4, 26)),
    boards = Math.ceil((front - BACK) / 0.62),
    deep = (front - BACK) / boards;
  for (let k = 0; k < boards; k++) {
    const z = front - k * deep,
      shift = k * 1.7,
      lies = (p) => [(p[0] + shift) * FINE, (p[2] + shift) * FINE];
    const tone = made(k % 2 ? tones('#c29463', '#b58756') : tones('#bd8e5d', '#b08150'), TIMBER, lies);
    s.patch((u, v) => [x(u), FLOOR, z - 0.012 - v * (deep - 0.012)], n, 2, tone, { way: [0, 1, 0], vary: 0.03 });
    s.patch((u, v) => [x(u), FLOOR, z - v * 0.012], 1, 1, MARK);
  }
  return s.done();
}
// A toothed wheel with spokes, facing up.
function wheel(teeth, r, seed) {
  const s = shape(seed, FINE),
    deep = 0.024,
    z = deep / 2,
    rim = r * 0.74,
    hub = r * 0.24;
  const p = (a, d, h) => [Math.sin(a) * d, h, -Math.cos(a) * d];
  const step = TAU / teeth;
  for (let k = 0; k < teeth; k++) {
    const a = k * step,
      edge = [
        [a, r * 0.88],
        [a + step * 0.16, r],
        [a + step * 0.42, r],
        [a + step * 0.58, r * 0.88],
        [a + step, r * 0.88],
      ];
    for (let i = 0; i < edge.length - 1; i++) {
      const [a0, d0] = edge[i],
        [a1, d1] = edge[i + 1];
      for (const h of [z, -z]) {
        s.tri(p(a0, rim, h), p(a1, rim, h), p(a1, d1, h), BRASS);
        s.tri(p(a0, rim, h), p(a1, d1, h), p(a0, d0, h), BRASS);
      }
      s.tri(p(a0, d0, z), p(a1, d1, z), p(a1, d1, -z), DEEP);
      s.tri(p(a0, d0, z), p(a1, d1, -z), p(a0, d0, -z), DEEP);
      s.tri(p(a0, rim, z), p(a1, rim, z), p(a1, rim, -z), DEEP);
      s.tri(p(a0, rim, z), p(a1, rim, -z), p(a0, rim, -z), DEEP);
    }
  }
  const arms = teeth > 12 ? 5 : 4;
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * TAU,
      w = r * 0.075,
      at = (d, side, h) => [Math.sin(a) * d + Math.cos(a) * w * side, h, Math.sin(a) * w * side - Math.cos(a) * d];
    const end = (d) => [at(d, -1, z * 0.7), at(d, 1, z * 0.7), at(d, 1, -z * 0.7), at(d, -1, -z * 0.7)];
    s.loop(end(hub * 0.8), end(rim * 1.02), BRASS);
  }
  const disc = (d, h) => Array.from({ length: 14 }, (_, k) => p((k / 14) * TAU, d, h));
  s.loop(disc(hub, -z), disc(hub, z * 1.7), DEEP);
  s.cap(disc(hub, z * 1.7), [0, z * 2.4, 0], SUN);
  return s.done(true);
}
