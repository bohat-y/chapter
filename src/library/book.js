import {
  mix,
  tones,
  EDGES,
  METAL,
  TIMBER,
  PAGE,
  LEATHER,
  made,
  clamp,
  lerp,
  smooth,
  shape,
} from '../lowpoly/shapes.js';

// The book. A closed shell (back board, hinge, round spine, hinge, front board) around two
// solid blocks of pages that part in the middle. Every corner is worked out from one number, how far
// the book is open (0 to 1), and neighbours share their corners, so no pose can show a gap.
const DEPTH = 100,
  BOARD = 3.2,
  SQUARE = 3,
  FAN = 2.4,
  BEVEL = 1.8,
  EDGEWAY = 3.6; // cover width, board thickness, how far boards stand out, how pages fan, bevel, hinge width
const PAPER = made(tones('#f3e9d2', '#eadcbc', 1.04), EDGES),
  GOLD = made(tones('#d8b06a', '#bd9350'), METAL),
  WOOD = made(tones('#cda06b', '#c39865'), TIMBER),
  WOOD_DARK = made(tones('#b78a5a', '#b08457'), TIMBER);
const WHITE = [
    [1.0, 1.008, 1.018],
    [0.99, 0.996, 1.0],
  ],
  FOLD = tones('#f6eedd', '#efe4cd', 1.03),
  LEAF = made(
    [
      [1.0, 1.006, 1.012],
      [0.975, 0.975, 0.962],
    ],
    PAGE,
  ); // paper under words is calm, nearly even

// Seen from above: where the two boards, the spine and the fold are. sx, sz: pixels per unit across and through the book.
function skeleton(T, o, sx, sz) {
  const turn = o * Math.PI,
    half = turn / 2,
    cos = Math.cos(turn),
    sin = Math.sin(turn),
    h = (T / 2 - BOARD) * sz,
    tb = BOARD * sz;
  const B = [0, -h],
    along = [-Math.sin(half), Math.cos(half)],
    F = [B[0] + 2 * h * along[0], B[1] + 2 * h * along[1]],
    out = [-Math.cos(half), -Math.sin(half)];
  const px = (n) => n * (Math.abs(out[0]) * sx + Math.abs(out[1]) * sz),
    flat = smooth(o),
    bow = lerp(T * 0.2 * sx, T * 0.05 * sz, flat);
  // a: distance from the hinge along a board, c: height above it, towards the pages.
  const sides = [(a, c) => [B[0] + a, B[1] + c], (a, c) => [F[0] + a * cos + c * sin, F[1] + a * sin - c * cos]];
  const off = (p, n) => [p[0] + out[0] * n, p[1] + out[1] * n],
    between = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
  const inner = (t) => off(between(B, F, t), bow * 0.86 * Math.sin(Math.PI * t));
  const b0 = off(sides[0](0, -tb * 0.92), px(0.5)),
    f0 = off(sides[1](0, -tb * 0.92), px(0.5));
  const outer = (t, more = 0) => off(between(b0, f0, t), bow * Math.sin(Math.PI * t) + px(more));
  return {
    turn,
    h,
    tb,
    F,
    sides,
    inner,
    outer,
    flat,
    S: inner(0.5),
    fold: [inner(0.5)[0] - B[0], inner(0.5)[1] - B[1]],
  };
}
const ARC = [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6);

function coverOf({ seed, u: T, h: H, tone: dye }, k, sx, sy, sz) {
  const s = shape(seed + 1),
    tone = made(dye, LEATHER),
    at = (p, y, a = p[0]) => [p[0], y * sy, p[1], a, y],
    jit = (n) => (s.rnd() - 0.5) * n,
    tall = Math.round(H / 14);
  const cols = [DEPTH, ...Array.from({ length: 8 }, (_, i) => lerp(DEPTH - BEVEL, EDGEWAY, i / 7))],
    rows = [0, ...Array.from({ length: tall + 1 }, (_, j) => lerp(BEVEL, H - BEVEL, j / tall)), H],
    end = rows.length - 1;
  const rim = -k.tb * (1 - BEVEL / BOARD);
  const boards = k.sides.map((side) =>
    rows.map((y, j) =>
      cols.map((a, i) => {
        const free = i > 1 && i < 8 && j > 1 && j < end - 1,
          da = jit(7),
          dy = jit(7),
          dc = jit(0.8),
          edge = !i || !j || j === end;
        return at(
          side((a + (free ? da : 0)) * sx, edge ? rim : -k.tb - (free ? dc * sz : 0)),
          y + (free ? dy : 0),
          a + (free ? da : 0),
        );
      }),
    ),
  );
  for (const b of boards) s.net(b, tone);
  // Spine: rounded, with two raised gold bands that are part of it.
  const band = (y) => [y - 4.6, y - 3.4, y + 3.4, y + 4.6],
    low = band(H * 0.085),
    high = band(H * 0.915),
    mid = Array.from({ length: tall - 3 }, (_, j) => lerp(low[3], high[0], (j + 1) / (tall - 2)));
  const ys = [0, BEVEL, ...low, ...mid, ...high, H - BEVEL, H],
    last = ys.length - 1,
    raised = (y) => low.slice(1, 3).includes(y) || high.slice(1, 3).includes(y),
    gold = (y) => low.includes(y) || high.includes(y);
  const groove = (side) => side(1.5 * sx, -k.tb * 0.4),
    spine = ys.map((y, j) => {
      const edge = !j || j === last,
        free = mid.includes(y);
      return [
        at(groove(k.sides[0]), y),
        ...ARC.map((t) => {
          const d = jit(0.7),
            dy = jit(5),
            p = k.outer(t, raised(y) ? 0.7 : free && t && t < 1 ? d : 0),
            q = k.inner(t);
          return at(
            edge ? [lerp(p[0], q[0], 0.3), lerp(p[1], q[1], 0.3)] : p,
            y + (free && t && t < 1 ? dy : 0),
            t * T * 1.3,
          );
        }),
        at(groove(k.sides[1]), y),
      ];
    });
  s.net(spine, (i, j) => (gold(ys[j]) && gold(ys[j + 1]) && ys[j + 1] - ys[j] < 8 ? GOLD : tone), 0.05);
  const column = (net, i) => net.map((row) => row[i]);
  s.zip(column(boards[0], 8), column(spine, 0), tone);
  s.zip(column(spine, 8), column(boards[1], 8), tone);
  // The inside of the shell, in one sheet, and the thin walls that close it all round.
  const under = [0, 0.25, 0.5, 0.75, 1].map((v) => [
    ...cols.map((a) => at(k.sides[0](a * sx, 0), v * H)),
    at(k.sides[0](1.5 * sx, 0), v * H),
    ...ARC.map((t) => at(k.inner(t), v * H)),
    at(k.sides[1](1.5 * sx, 0), v * H),
    ...[...cols].reverse().map((a) => at(k.sides[1](a * sx, 0), v * H)),
  ]);
  s.net(under, tone);
  for (const [j, y, v] of [
    [0, 0, 0],
    [end, last, 4],
  ])
    s.net([[...boards[0][j], ...spine[y], ...[...boards[1][j]].reverse()], under[v]], tone);
  s.zip(column(boards[0], 0), column(under, 0), tone);
  s.zip(column(boards[1], 0), column(under, under[0].length - 1), tone);
  // Brass corners: closed little caps around the corners of both boards.
  for (const side of k.sides)
    for (const [y, d] of [
      [0, 1],
      [H, -1],
    ]) {
      const p = [
          [DEPTH + 0.3, y - 0.3 * d],
          [DEPTH + 0.3, y + 11.5 * d],
          [DEPTH - 11.2, y - 0.3 * d],
        ],
        a = p.map(([x, z]) => at(side(x * sx, 0.6 * sz), z)),
        b = p.map(([x, z]) => at(side(x * sx, -k.tb - 0.5 * sz), z)),
        top = at(side((DEPTH - 3) * sx, -k.tb - 1.9 * sz), y + 3 * d);
      s.tri(a[0], a[1], a[2], GOLD);
      s.loop(a, b, GOLD);
      s.cap(b, top, GOLD);
    }
  return s.done();
}

// One block of pages, lying on one board, from the outer edge to the fold.
const LEVEL = 6,
  CURVE = 5;
function foldLine(k, sx) {
  // the page's own surface, outer edge first: level, then rolling down into the fold
  const R = (DEPTH - SQUARE - FAN * k.flat) * sx,
    w = 6 * sx,
    line = [];
  for (let i = 0; i <= LEVEL; i++) line.push([lerp(R, w, i / LEVEL), k.h]);
  for (let i = 1; i <= CURVE; i++) {
    const q = i / CURVE;
    line.push([lerp(w, k.fold[0], q), k.h - (k.h - k.fold[1]) * q ** 2.4]);
  }
  return line;
}
const sz_ = (k) => k.tb / BOARD; // pixels per unit through the book
function pagesOf({ seed, h: H }, k, side, sx, sy) {
  const s = shape(seed + 101),
    n = LEVEL + CURVE,
    rows = 8,
    layers = 2,
    high = foldLine(k, sx),
    R = (DEPTH - SQUARE) * sx,
    w = 6 * sx;
  const low = high.map((_, i) => {
    if (i <= LEVEL) return [lerp(R, w, i / LEVEL), 0];
    if (i === LEVEL + 1) return [w / 2, 0];
    if (i === n) return k.fold;
    const [x, z] = k.inner((i - LEVEL - 2) / 6),
      [bx, bz] = k.sides[0](0, 0);
    return [x - bx, z - bz];
  });
  const point = (i, v, y, da = 0, dy = 0, along = 0) => {
    const a = lerp(low[i][0], high[i][0], v) + da,
      c = lerp(low[i][1], high[i][1], v),
      q = side(a, c),
      inset = SQUARE + FAN * k.flat * v * (i <= LEVEL ? 1 : 1 - (i - LEVEL) / CURVE);
    return [q[0], (inset + (H - 2 * inset) * y + dy) * sy, q[1], along ? i * 9 : y * H, (v * k.h) / sz_(k)];
  };
  const across = Array.from({ length: n + 1 }, (_, i) => i),
    up = Array.from({ length: rows + 1 }, (_, j) => j / rows),
    deep = Array.from({ length: layers + 1 }, (_, l) => l / layers);
  s.net(
    up.map((y, j) =>
      across.map((i) => {
        const da = (s.rnd() - 0.5) * 8 * sx,
          dy = (s.rnd() - 0.5) * 8,
          free = i && i < n && j && j < rows;
        return point(i, 1, y, free && i < LEVEL ? da : 0, free ? dy : 0);
      }),
    ),
    (i) => {
      const t = Math.max(0, i - LEVEL + 1) / CURVE;
      return made([mix(WHITE[0], FOLD[0], t), mix(WHITE[1], FOLD[1], t)], PAGE);
    },
    0.006,
  );
  s.net(
    up.map((y) => across.map((i) => point(i, 0, y))),
    PAPER,
  );
  s.net(
    deep.map((v) => up.map((y) => point(0, v, y))),
    PAPER,
    0.03,
  );
  for (const y of [0, 1])
    s.net(
      deep.map((v) => across.map((i) => point(i, v, y, 0, 0, 1))),
      PAPER,
      0.03,
    );
  return s.done();
}
// Everything at once, for a book of any size, open any amount.
function bookAt(b, open, sx = 1, sy = 1, sz = 1) {
  const k = skeleton(b.u, open, sx, sz);
  return { k, cover: coverOf(b, k, sx, sy, sz), pages: k.sides.map((side) => pagesOf(b, k, side, sx, sy)) };
}
// A page on its way over. It leaves from exactly where the right page lies and arrives exactly on the left one.
function leafOf(b, k, a, i, sx, sy) {
  const s = shape(300 + i),
    line = foldLine(k, sx).reverse(),
    path = [line[0]];
  for (let j = 1; j < line.length; j++) {
    const cut = j > CURVE ? 2 : 1;
    for (let c = 1; c <= cut; c++)
      path.push([lerp(line[j - 1][0], line[j][0], c / cut), lerp(line[j - 1][1], line[j][1], c / cut)]);
  }
  const steps = path
      .slice(1)
      .map((p, j) => [
        Math.hypot(p[0] - path[j][0], p[1] - path[j][1]),
        Math.atan2(p[1] - path[j][1], p[0] - path[j][0]),
      ]),
    length = steps.reduce((n, p) => n + p[0], 0),
    start = k.sides[0](...line[0]),
    rows = 6,
    inset = SQUARE + FAN * k.flat + 0.2;
  s.net(
    Array.from({ length: rows + 1 }, (_, j) => {
      const v = j / rows,
        t = clamp(a + 0.07 * (v - 0.4) * Math.sin(Math.PI * a));
      let [x, z] = start,
        run = 0;
      const dot = (n, x, z) => {
        const q = n <= CURVE ? 1 - n / CURVE : 0,
          room = lerp(inset, SQUARE, q);
        return [x, (room + (b.h - 2 * room) * v) * sy, z];
      };
      return [
        dot(0, x, z),
        ...steps.map(([d, lie], n) => {
          run += d;
          const q = run / length,
            angle = lerp(lie, k.turn - lie, t) + 1.05 * q * Math.sin(Math.PI * t) * Math.cos(Math.PI * t * 0.82);
          x += Math.cos(angle) * d;
          z += Math.sin(angle) * d;
          return dot(n + 1, x, z);
        }),
      ];
    }),
    LEAF,
    0.014,
  );
  return s.done();
}

export { DEPTH, WOOD, WOOD_DARK, bookAt, leafOf };
