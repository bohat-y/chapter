// The planet's geometry: a faceted ball with raised, softly mountainous land. The land
// itself is one bit per facet (land.js, made by scripts/globe.mjs), so no map library ships.
export const FREQUENCY = 30;

function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const normalize = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const RAD = Math.PI / 180;
// Longitude 0 faces the viewer (+z), east is to the right (+x), north is up (+y).
export const toVector = (lat, lon) => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
];
export const toLatLon = ([x, y, z]) => [Math.asin(y) / RAD, Math.atan2(x, z) / RAD];

// An icosahedron divided evenly, then nudged so the facets look cut by hand.
export function grid(f = FREQUENCY) {
  const t = (1 + Math.sqrt(5)) / 2;
  const corners = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map(normalize);
  const sides = [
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
  ];
  const vertices = [];
  const index = new Map();
  const faces = [];
  const vertex = (p) => {
    const v = normalize(p);
    const key = v.map((n) => Math.round(n * 1e4)).join();
    if (!index.has(key)) index.set(key, vertices.push(v) - 1);
    return index.get(key);
  };
  for (const [a, b, c] of sides) {
    const at = (i, j) =>
      [0, 1, 2].map(
        (k) => corners[a][k] + ((corners[b][k] - corners[a][k]) * i + (corners[c][k] - corners[a][k]) * j) / f,
      );
    for (let i = 0; i < f; i++)
      for (let j = 0; j < f - i; j++) {
        faces.push([vertex(at(i, j)), vertex(at(i + 1, j)), vertex(at(i, j + 1))]);
        if (j < f - i - 1) faces.push([vertex(at(i + 1, j)), vertex(at(i + 1, j + 1)), vertex(at(i, j + 1))]);
      }
  }
  const rnd = random(7);
  const nudge = 0.5 / f;
  for (let i = 0; i < vertices.length; i++) vertices[i] = normalize(vertices[i].map((n) => n + (rnd() - 0.5) * nudge));
  return { vertices, faces };
}
export const centre = (vertices, face) =>
  normalize([0, 1, 2].map((k) => vertices[face[0]][k] + vertices[face[1]][k] + vertices[face[2]][k]));

// Mountain ranges as lines: from, to, height, width in degrees.
const RANGES = [
  [36, 72, 28, 95, 1, 7],
  [44, 70, 50, 95, 0.55, 5],
  [-5, -78, -42, -71, 0.95, 4],
  [8, -75, -5, -78, 0.8, 3.5],
  [58, -128, 36, -106, 0.75, 5],
  [46, 7, 47, 14, 0.7, 3],
  [42, 43, 40, 48, 0.6, 3],
  [66, 60, 52, 58, 0.45, 2.5],
  [33, -6, 35, 4, 0.5, 2.5],
  [12, 38, 6, 39, 0.6, 4],
  [-2, 36, -6, 36, 0.5, 2.5],
  [-27, 29, -31, 28, 0.45, 3],
  [-18, 145, -37, 148, 0.35, 3],
  [-42, 171, -45, 168, 0.6, 2],
  [62, 8, 68, 17, 0.5, 3],
  [37, 138, 35, 137, 0.6, 2],
  [25, -103, 19, -99, 0.45, 4],
  [64, 135, 60, 150, 0.4, 6],
];
// Dry country: latitude, longitude, reach north–south and east–west.
const DRY = [
  [23, 10, 9, 24],
  [22, 46, 9, 11],
  [30, 60, 5, 9],
  [42, 103, 5, 13],
  [39, 80, 4, 10],
  [-25, 132, 8, 13],
  [-23, 18, 6, 6],
  [34, -112, 5, 7],
  [-22, -69, 7, 2.5],
  [45, 60, 4, 10],
  [-42, -69, 6, 3],
];
const near = (lat, lon, [a, b, r, s]) => ((lat - a) / r) ** 2 + ((lon - b) / s) ** 2;
function mountain(lat, lon) {
  let h = 0;
  for (const [a, b, c, d, height, width] of RANGES) {
    const k = Math.cos(((a + c) / 2) * RAD);
    const px = (lon - b) * k,
      py = lat - a,
      qx = (d - b) * k,
      qy = c - a;
    const t = Math.max(0, Math.min(1, (px * qx + py * qy) / (qx * qx + qy * qy)));
    const distance = Math.hypot(px - qx * t, py - qy * t);
    h = Math.max(h, height * Math.max(0, 1 - distance / width));
  }
  return h;
}

const NIGHT = [0.5, 0.6, 0.82];
const smooth = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const C = {
  deep: hex('#c9d3c0'),
  sea: hex('#d6dcc9'),
  shore: hex('#ebe6d0'),
  meadow: hex('#aab27f'),
  forest: hex('#6f8f6a'),
  jungle: hex('#557a56'),
  taiga: hex('#8a9f80'),
  sand: hex('#e6c892'),
  dune: hex('#d7b076'),
  rock: hex('#ab9174'),
  snow: hex('#fffdf7'),
  ice: hex('#f6f1e3'),
};

// Triangles as flat arrays of position, normal, colour and material, the way draw.js wants them.
export function buildPlanet(landBits) {
  const { vertices, faces } = grid();
  const rnd = random(11);
  const land = faces.map((_, i) => (landBits[i >> 3] >> (i & 7)) & 1);
  const touchesSea = new Uint8Array(vertices.length);
  const touchesLand = new Uint8Array(vertices.length);
  faces.forEach((f, i) => f.forEach((v) => ((land[i] ? touchesLand : touchesSea)[v] = 1)));
  const rough = vertices.map(() => rnd());
  const raised = vertices.map((v, i) => {
    if (!touchesLand[i]) return 1 - 0.003 * rough[i];
    if (touchesSea[i]) return 1.008;
    const [lat, lon] = toLatLon(v);
    const h = mountain(lat, lon);
    return 1.016 + 0.007 * rough[i] + h * (0.03 + 0.045 * rough[i]);
  });
  const out = [];
  const trees = [];
  // Where it is night now, the ground is painted darker: the lamp in the room lights all of it.
  const sun = sunVector();
  const light = (up) => {
    const day = smooth((up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2] + 0.2) / 0.46);
    return NIGHT.map((v) => v + (1 - v) * day);
  };
  const push = (a, b, c, color) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = normalize([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    for (const p of [a, b, c]) {
      const k = light(p);
      out.push(...p, ...n, color[0] * k[0], color[1] * k[1], color[2] * k[2], p[0] * 150, p[1] * 150, 0);
    }
  };
  faces.forEach((f, i) => {
    const c = centre(vertices, f);
    const [lat, lon] = toLatLon(c);
    const p = f.map((v) => vertices[v].map((n) => n * raised[v]));
    const shade = (rnd() - 0.5) * (land[i] ? 0.08 : 0.035);
    let color;
    if (!land[i]) {
      const coast = f.some((v) => touchesLand[v]);
      color = Math.abs(lat) > 80 ? C.ice : coast ? C.shore : mix(C.sea, C.deep, 0.5 + rnd() * 0.22);
    } else {
      const height = (raised[f[0]] + raised[f[1]] + raised[f[2]]) / 3 - 1.02;
      const dry = Math.min(...DRY.map((d) => near(lat, lon, d)));
      const cold = Math.abs(lat);
      const polar = lat < -60 || lat > 74 || (lat > 60 && lon > -58 && lon < -18);
      if (polar) color = mix(C.ice, C.snow, rnd());
      else if (height > 0.034) color = C.snow;
      else if (height > 0.014) color = mix(C.rock, C.snow, rnd() * 0.25);
      else if (dry < 1) color = mix(C.sand, C.dune, rnd());
      else {
        color =
          cold < 14
            ? mix(C.jungle, C.forest, rnd())
            : cold > 52
              ? mix(C.taiga, C.forest, rnd() * 0.7)
              : mix(C.meadow, C.forest, rnd() * 0.75);
        if (dry < 1.5) color = mix(color, C.sand, 0.45);
        else if (rnd() < (cold < 14 ? 0.24 : cold > 52 ? 0.13 : 0.1) && f.every((v) => !touchesSea[v]))
          trees.push([c, height + 1.018, cold > 45]);
      }
    }
    push(
      ...p,
      color.map((n) => Math.max(0, Math.min(1, n + shade))),
    );
  });
  // Trees: three-sided cones, just enough to catch the light.
  for (const [c, r, pine] of trees) {
    const side = normalize(Math.abs(c[1]) < 0.9 ? [c[2], 0, -c[0]] : [1, 0, 0]);
    const up = [c[1] * side[2] - c[2] * side[1], c[2] * side[0] - c[0] * side[2], c[0] * side[1] - c[1] * side[0]];
    const size = 0.011 + rnd() * 0.006,
      tall = size * (pine ? 2.4 : 2),
      turn = rnd() * 6;
    const foot = [0, 1, 2, 3].map((k) => {
      const a = turn + (k * Math.PI) / 2;
      return c.map((n, i) => n * (r - 0.004) + (side[i] * Math.cos(a) + up[i] * Math.sin(a)) * size);
    });
    const top = c.map((n) => n * (r + tall));
    const green = mix(pine ? hex('#3f5f4c') : hex('#4f6f5c'), hex('#7d9c74'), rnd() * 0.6);
    for (let k = 0; k < 4; k++) push(foot[k], foot[(k + 1) % 4], top, green);
  }
  return new Float32Array(out);
}

// Puffs of cloud, each a few overlapping faceted lumps.
export function buildClouds(count = 13) {
  const rnd = random(23);
  const { vertices, faces } = grid(2);
  const out = [];
  const white = [1, 0.985, 0.94];
  for (let i = 0; i < count; i++) {
    const lat = (rnd() - 0.5) * 120;
    const lon = (i / count) * 360 + rnd() * 20;
    for (let k = 0; k < 5; k++) {
      const at = toVector(lat + (rnd() - 0.5) * 2.4, lon + (k - 2) * 2.7);
      const size = (0.03 + rnd() * 0.011) * [0.7, 1.1, 1.4, 1.05, 0.65][k];
      const p = vertices.map((v) => {
        const along = v[0] * at[0] + v[1] * at[1] + v[2] * at[2];
        return v.map(
          (n, j) =>
            at[j] * 1.062 +
            (n - at[j] * along * 0.5) * size * (0.92 + (0.16 * (((v[0] * 91 + v[1] * 47 + k) % 1) + 1)) / 2),
        );
      });
      for (const [a, b, c] of faces) {
        const A = p[a],
          B = p[b],
          D = p[c];
        const u = B.map((n, j) => n - A[j]),
          w = D.map((n, j) => n - A[j]);
        const normal = normalize([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
        for (const q of [A, B, D]) out.push(...q, ...normal, ...white, 0, 0, 0);
      }
    }
  }
  return new Float32Array(out);
}

// Where the sun stands overhead. Its path through the year, as it lies over the ground `now`, is the
// same with another `day`.
const TILT = 23.44 * RAD;
const since = (date) => date.getTime() / 864e5 - 10957.5; // days from noon on 1 January 2000
export function sunVector(day = new Date(), now = day) {
  const d = since(day),
    g = (357.53 + 0.9856 * d) * RAD;
  const along = (280.46 + 0.98565 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const turned = 280.46 + 360.98564737 * since(now);
  return toVector(
    Math.asin(Math.sin(TILT) * Math.sin(along)) / RAD,
    Math.atan2(Math.cos(TILT) * Math.sin(along), Math.cos(along)) / RAD - turned,
  );
}
