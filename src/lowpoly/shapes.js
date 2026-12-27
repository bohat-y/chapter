// Shapes for the low-poly people and the library. Everything is cut from small uneven facets in two mixed tones, like the globe.
const random = (seed) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const tones = (a, b, gain = 1) => [hex(a).map((n) => n * gain), hex(b).map((n) => n * gain)];
// What things are made of; draw.js knows how each of them looks. A tone may also say how the pattern lies on it (uv).
const PLAIN = 0,
  SKIN = 1,
  KNIT = 2,
  CLOTH = 3,
  HAIR = 4,
  METAL = 5,
  LEATHER = 6,
  EDGES = 7,
  TIMBER = 8,
  PAGE = 9,
  TWEED = 10,
  CURLS = 11;
const SOFT = [0.25, 0.8, 0.55, 0.45, 0.6, 0.35, 0.2, 0, 0, 0, 0.5, 0.7]; // how round its facets look: 0 is cut, 1 is smooth
const made = (tone, stuff, uv) => Object.assign([...tone], { stuff, uv });
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

const EVEN = 0.42; // how far neighbouring facets may differ in colour; the light does the rest
function shape(seed, unit = 1) {
  const rnd = random(seed * 7919 + 13),
    out = [];
  const tri = (a, b, c, tone, vary = 0.07) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(...n) || 1;
    const s = (rnd() - 0.5) * vary * EVEN,
      color = mix(tone[0], tone[1], 0.5 + (rnd() - 0.5) * EVEN).map((v) => v + s),
      [x, y, z] = n.map(Math.abs),
      lies = z >= x && z >= y ? [0, 1] : x > y ? [2, 1] : [0, 2];
    for (const p of [a, b, c]) {
      const q = p.length > 3 ? [p[3], p[4]] : tone.uv ? tone.uv(p) : [p[lies[0]] * unit, p[lies[1]] * unit];
      out.push(
        p[0],
        p[1],
        p[2],
        n[0] / l,
        n[1] / l,
        n[2] / l,
        color[0],
        color[1],
        color[2],
        q[0],
        q[1],
        tone.stuff || 0,
      );
    }
  };
  // A surface at(u, v) cut into uneven triangles. `lift` pushes the inner corners in and out along `way`.
  const patch = (at, nu, nv, tone, { rough = 0, way = [0, 0, 1], wobble = 0.5, vary } = {}) => {
    const p = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const inner = i && j && i < nu && j < nv;
        const q = at((i + (inner ? (rnd() - 0.5) * wobble : 0)) / nu, (j + (inner ? (rnd() - 0.5) * wobble : 0)) / nv);
        const d = inner ? (rnd() - 0.5) * rough : 0;
        p.push(q.map((n, k) => n + way[k] * d));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = p[j * (nu + 1) + i],
          b = p[j * (nu + 1) + i + 1],
          c = p[(j + 1) * (nu + 1) + i + 1],
          d = p[(j + 1) * (nu + 1) + i];
        const t = typeof tone === 'function' ? tone(i, j) : tone;
        if (rnd() < 0.5) {
          tri(a, b, c, t, vary);
          tri(a, c, d, t, vary);
        } else {
          tri(a, b, d, t, vary);
          tri(b, c, d, t, vary);
        }
      }
  };
  const box = (x0, x1, y0, y1, z0, z1, tone, [nx, ny, nz] = [1, 1, 1], rough = 0) => {
    const X = x1 - x0,
      Y = y1 - y0,
      Z = z1 - z0;
    patch((u, v) => [x0 + u * X, y0 + v * Y, z1], nx, ny, tone, { rough });
    patch((u, v) => [x1 - u * X, y0 + v * Y, z0], nx, ny, tone, { rough });
    patch((u, v) => [x1, y0 + v * Y, z1 - u * Z], nz, ny, tone, { rough, way: [1, 0, 0] });
    patch((u, v) => [x0, y0 + v * Y, z0 + u * Z], nz, ny, tone, { rough, way: [1, 0, 0] });
    patch((u, v) => [x0 + u * X, y1, z1 - v * Z], nx, nz, tone, { rough, way: [0, 1, 0] });
    patch((u, v) => [x0 + u * X, y0, z0 + v * Z], nx, nz, tone, { rough, way: [0, 1, 0] });
  };
  const ring = (x, y, z, r, n, turn = 0.3) =>
    Array.from({ length: n }, (_, k) => {
      const a = turn + (k / n) * Math.PI * 2;
      return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
    });
  const loop = (low, high, tone) =>
    low.forEach((a, k) => {
      const m = (k + 1) % low.length;
      tri(a, low[m], high[m], tone);
      tri(a, high[m], high[k], tone);
    });
  const cap = (points, top, tone) => points.forEach((a, k) => tri(a, points[(k + 1) % points.length], top, tone));
  const cone = (x, y, z, r, h, n, tone) => cap(ring(x, y, z, r, n, rnd() * 6), [x, y + h, z], tone);
  const tube = (x, z, r0, r1, y0, y1, n, tone) => loop(ring(x, y0, z, r0, n), ring(x, y1, z, r1, n), tone);
  const lump = (x, y, z, r, tone, [sx, sy, sz] = [1, 1, 1]) => {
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
    const f = [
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
    const at = new Map(),
      put = (p) => {
        const l = Math.hypot(...p),
          q = p.map((n) => n / l),
          key = q.map((n) => n.toFixed(3)).join();
        if (!at.has(key)) {
          const k = 0.88 + rnd() * 0.2;
          at.set(key, [x + q[0] * r * sx * k, y + q[1] * r * sy * k, z + q[2] * r * sz * k]);
        }
        return at.get(key);
      };
    const mid = (a, b) => a.map((n, i) => (n + b[i]) / 2);
    for (const [a, b, c] of f.map((t) => t.map((i) => v[i]))) {
      const ab = mid(a, b),
        bc = mid(b, c),
        ca = mid(c, a);
      for (const t of [
        [a, ab, ca],
        [ab, b, bc],
        [ca, bc, c],
        [ab, bc, ca],
      ])
        tri(...t.map(put), tone);
    }
  };
  // A flat outline (counter-clockwise) raised in the middle, like a cut stone.
  const gem = (points, high, tone, z = 0, bend = 0.5) => {
    const c = points.reduce((s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length], [0, 0]);
    const base = points.map(([x, y]) => [x, y, z]),
      inner = points.map(([x, y]) => [
        c[0] + (x - c[0]) * bend,
        c[1] + (y - c[1]) * bend,
        z + high * (0.75 + rnd() * 0.2),
      ]);
    loop(base, inner, tone);
    cap(inner, [c[0], c[1], z + high], tone);
  };
  // A net of corners made elsewhere; a strip between two rows of corners that need not match in number.
  const net = (g, tone, vary = 0.05) => {
    for (let j = 0; j < g.length - 1; j++)
      for (let i = 0; i < g[j].length - 1; i++) {
        const a = g[j][i],
          b = g[j][i + 1],
          c = g[j + 1][i + 1],
          d = g[j + 1][i],
          t = typeof tone === 'function' ? tone(i, j) : tone;
        if (rnd() < 0.5) {
          tri(a, b, c, t, vary);
          tri(a, c, d, t, vary);
        } else {
          tri(a, b, d, t, vary);
          tri(b, c, d, t, vary);
        }
      }
  };
  const zip = (a, b, tone, vary = 0.05) => {
    let i = 0,
      j = 0;
    while (i < a.length - 1 || j < b.length - 1) {
      if (j === b.length - 1 || (i < a.length - 1 && a[i + 1][1] <= b[j + 1][1]))
        (tri(a[i], a[i + 1], b[j], tone, vary), i++);
      else (tri(a[i], b[j + 1], b[j], tone, vary), j++);
    }
  };
  return {
    rnd,
    tri,
    net,
    zip,
    patch,
    box,
    ring,
    loop,
    cap,
    cone,
    tube,
    lump,
    gem,
    done: (round) => (round ? rounded(new Float32Array(out)) : new Float32Array(out)),
  };
}
// Facets that meet at a gentle angle share some of their light, each material as much as suits it.
const keyOf = (d, i) => `${Math.round(d[i] * 200)},${Math.round(d[i + 1] * 200)},${Math.round(d[i + 2] * 200)}`;
function rounded(d) {
  const at = new Map();
  for (let i = 0; i < d.length; i += 12) {
    const k = keyOf(d, i);
    at.has(k) ? at.get(k).push(i) : at.set(k, [i]);
  }
  const flat = d.slice();
  for (const all of at.values())
    for (const i of all) {
      const s = SOFT[d[i + 11]];
      if (!s) continue;
      let x = 0,
        y = 0,
        z = 0;
      for (const j of all) {
        const q = flat[i + 3] * flat[j + 3] + flat[i + 4] * flat[j + 4] + flat[i + 5] * flat[j + 5];
        if (q > 0.3) {
          x += flat[j + 3];
          y += flat[j + 4];
          z += flat[j + 5];
        }
      }
      const l = Math.hypot(x, y, z) || 1,
        n = [x / l, y / l, z / l].map((v, k) => lerp(flat[i + 3 + k], v, s)),
        m = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) d[i + 3 + k] = n[k] / m;
    }
  return d;
}
// How open each corner is to the room around it: rays go out, and whatever they meet nearby takes light away.
function openness(d, reach, rays = 40) {
  const tris = [];
  for (let i = 0; i < d.length; i += 36) {
    const a = [d[i], d[i + 1], d[i + 2]],
      e = [d[i + 12] - a[0], d[i + 13] - a[1], d[i + 14] - a[2]],
      f = [d[i + 24] - a[0], d[i + 25] - a[1], d[i + 26] - a[2]];
    tris.push([
      ...a,
      ...e,
      ...f,
      ...[0, 1, 2].map((k) => (a[k] + a[k] + e[k] + a[k] + f[k]) / 3),
      Math.max(Math.hypot(...e), Math.hypot(...f)),
    ]);
  }
  const at = new Map(),
    order = [];
  for (let i = 0; i < d.length; i += 12) {
    const k = keyOf(d, i);
    let v = at.get(k);
    if (!v) {
      at.set(k, (v = { p: [d[i], d[i + 1], d[i + 2]], n: [0, 0, 0] }));
      order.push(v);
    }
    for (let c = 0; c < 3; c++) v.n[c] += d[i + 3 + c];
  }
  const ways = Array.from({ length: rays }, (_, i) => {
    const y = 1 - (2 * i + 1) / rays,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  return order.map(({ p, n }) => {
    const l = Math.hypot(...n) || 1,
      m = n.map((v) => v / l),
      o = p.map((v, k) => v + m[k] * reach * 0.03),
      close = tris.filter((t) => Math.hypot(t[9] - o[0], t[10] - o[1], t[11] - o[2]) < reach + t[12]);
    let open = 0,
      all = 0;
    for (const w of ways) {
      const c = w[0] * m[0] + w[1] * m[1] + w[2] * m[2];
      if (c < 0.05) continue;
      all += c;
      let hit = reach;
      for (const [ax, ay, az, ex, ey, ez, fx, fy, fz] of close) {
        const px = w[1] * fz - w[2] * fy,
          py = w[2] * fx - w[0] * fz,
          pz = w[0] * fy - w[1] * fx,
          det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-9) continue;
        const tx = o[0] - ax,
          ty = o[1] - ay,
          tz = o[2] - az,
          u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * ez - tz * ey,
          qy = tz * ex - tx * ez,
          qz = tx * ey - ty * ex,
          v = (w[0] * qx + w[1] * qy + w[2] * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (fx * qx + fy * qy + fz * qz) / det;
        if (t > 0 && t < hit) hit = t;
      }
      open += c * Math.sqrt(hit / reach);
    }
    return all ? open / all : 1;
  });
}
// Darken the corners by that much; hollows turn warm rather than grey.
function settle(d, list, deep = 0.75) {
  const at = new Map();
  let n = 0;
  for (let i = 0; i < d.length; i += 12) {
    const k = keyOf(d, i);
    if (!at.has(k)) at.set(k, list[n++]);
    const o = 1 - (1 - at.get(k)) * deep;
    d[i + 6] *= o ** 0.8;
    d[i + 7] *= o;
    d[i + 8] *= o ** 1.1;
  }
  return d;
}
const finish = (s, reach) => {
  const d = s.done(true);
  return settle(d, openness(d, reach, 26));
};

// Turn every facet's back to the inside, so that neighbours agree on what is out.
function outward(d, middle) {
  for (let i = 0; i < d.length; i += 36) {
    const c = [0, 1, 2].map((k) => (d[i + k] + d[i + 12 + k] + d[i + 24 + k]) / 3),
      m = middle(c);
    if ((c[0] - m[0]) * d[i + 3] + (c[1] - m[1]) * d[i + 4] + (c[2] - m[2]) * d[i + 5] < 0) {
      for (let k = 0; k < 12; k++) {
        const t = d[i + 12 + k];
        d[i + 12 + k] = d[i + 24 + k];
        d[i + 24 + k] = t;
      }
      for (let v = 0; v < 36; v += 12) for (let k = 3; k < 6; k++) d[i + v + k] *= -1;
    }
  }
  return d;
}

export {
  hex,
  mix,
  tones,
  PLAIN,
  SKIN,
  KNIT,
  CLOTH,
  HAIR,
  METAL,
  LEATHER,
  EDGES,
  TIMBER,
  PAGE,
  TWEED,
  CURLS,
  made,
  clamp,
  lerp,
  smooth,
  shape,
  keyOf,
  rounded,
  openness,
  settle,
  finish,
  outward,
};
