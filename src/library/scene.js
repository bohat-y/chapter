// The library in three dimensions. The page's own layout decides where every book and shelf
// is; this draws them there. One canvas lies under the words (shelves, the open page), one
// over them (whatever moves: a book in the air, a turning page, the quill).
import { hex, mix, tones, clamp, lerp, smooth, rounded } from '../lowpoly/shapes.js';
import { M, painter, lampAt } from '../lowpoly/draw.js';
import { taste, calm } from '../taste.svelte.js';
import { DEPTH, bookAt, leafOf } from './book.js';
import { motif, relief, thing, hill, plank, QUILL } from './things.js';
import { chaptersOf } from './shelf.js';
import { inkInto, pencil } from './pen.js';

export const COVER = [
  ['#8397a1', '#667d8b'],
  ['#6b8290', '#4f6777'],
  ['#8fa585', '#6f8f6a'],
  ['#6f8f6a', '#557a56'],
  ['#567a5a', '#3f5f4c'],
  ['#c3bd83', '#a3a468'],
  ['#dcb878', '#c4964e'],
  ['#e8cd9a', '#d5b077'],
  ['#c58354', '#a5613d'],
  ['#a55d4e', '#8a4145'],
  ['#7c4d44', '#5f3638'],
  ['#4f6678', '#394e60'],
];
export const TALL = [132, 141, 127, 138, 145, 130, 136, 125, 143, 133, 140, 135];
export const heightOf = (b) => TALL[(b.month + b.year) % 12];

// How long things take at normal speed, in milliseconds.
const PACE = {
  arrive: 760,
  stagger: 55,
  fly: 1000,
  lid: 1600,
  leaf: 1350,
  follow: 300,
  close: 950,
  home: 900,
  clear: 700,
  lift: 800,
  rest: 950,
};
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const line = (t) => t;
const soft = (t) => 0.5 - Math.cos(Math.PI * t) / 2;

// Every word that lies on a book or a shelf, drawn once into one picture.
const CELL = [320, 72];
const SIDE = 1024;
function lettering(shelf) {
  const style = getComputedStyle(document.documentElement),
    serif = style.getPropertyValue('--serif'),
    sans = style.getPropertyValue('--sans');
  const list = new Map([
    ...shelf.map((b) => [b.name, `600 50px ${serif}`]),
    ...shelf.map((b) => [`${b.year}`, `700 50px ${sans}`]),
    ...shelf.map((b) => [chaptersOf(b), `500 46px ${sans}`]),
  ]);
  const words = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }),
    cells = new Map(),
    c = words.getContext('2d');
  const draw = () => {
    c.clearRect(0, 0, SIDE, SIDE);
    Object.assign(c, { fillStyle: '#fff', textAlign: 'center', textBaseline: 'middle' });
    [...list].slice(0, 3 * Math.floor(SIDE / CELL[1])).forEach(([text, font], i) => {
      const x = (i % 3) * CELL[0],
        y = Math.floor(i / 3) * CELL[1];
      c.font = font;
      c.fillText(text, x + CELL[0] / 2, y + CELL[1] / 2 + 2, CELL[0] - 12);
      cells.set(text, [x / SIDE, (y + CELL[1]) / SIDE, CELL[0] / SIDE, -CELL[1] / SIDE]);
    });
  };
  draw();
  return {
    words,
    cells,
    draw,
    fonts: Promise.all([...new Set(list.values())].map((font) => document.fonts.load(font, 'December 2026'))),
  };
}
const THICK = 32; // how thick an open book lies, in pixels
const BLUR = 1.5;

// `fill(book)` puts a book's chapters on the page, `all(yes)` shows or hides the older years;
// both must be done when they return.
export function libraryScene({ app, page, under, over, shelf, fill, all }) {
  const letters = lettering(shelf),
    back = painter(under, letters),
    front = back && painter(over, letters);
  if (!back || !front) app.dataset.plain = '';
  const newest = shelf.at(-1).year;
  const books = shelf.map((b, i) => ({
    ...b,
    seed: i,
    u: b.thick,
    h: heightOf(b),
    says: chaptersOf(b),
    current: i === shelf.length - 1,
    tone: (([a, z]) => [mix(a, z, 0.22), mix(a, z, 0.78)])(tones(...COVER[b.month], 1.04)),
    ink: hex(b.month > 4 && b.month < 8 ? '#2b2014' : '#fff8ea'),
    k: 0,
    lid: 0,
    pop: 0,
    speed: 0,
    to: 0,
    in: 0,
    side: 0, // on the shelf, closed, still, not here yet
  }));
  const CURRENT = books.at(-1);
  if (back) for (const b of books) rounded((b.shape = bookAt(b, 0)).cover);
  const buttonOf = (b) => app.querySelector(`.lib-book[data-key="${b.key}"]`);
  let gone = false;

  // ---- Where things are.
  let view = { w: 1, h: 1 },
    planks = [],
    props = [],
    leftWide = false;
  const rectOf = (el) => {
    const o = app.getBoundingClientRect(),
      r = el.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  };
  function layout() {
    if (!back || gone) return;
    view = { w: app.clientWidth, h: app.scrollHeight };
    leftWide = innerWidth >= 1270;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6e6 / (view.w * view.h)));
    const wiped = back.fit(view.w, view.h, scale) | front.fit(view.w, view.h, scale);
    for (const b of books) {
      const r = rectOf(buttonOf(b));
      b.shown = r.w > 0;
      if (b.shown) b.at = r;
    }
    planks = [...app.querySelectorAll('.lib-plank')]
      .map((el) => ({ ...rectOf(el), year: +el.dataset.year }))
      .filter((r) => r.w)
      .map((r) => ({ ...r, shape: plank(r.w) }));
    props = [...app.querySelectorAll('.lib-thing')]
      .map((el) => ({ ...rectOf(el), shape: thing(el.dataset.kind) }))
      .filter((r) => r.w);
    for (const b of books) {
      const p = planks.find((q) => q.year === b.year) || planks[0];
      if (p) b.shelfX = p.x + p.w / 2;
    }
    if (open && open.k === 1 && page.offsetWidth) open.panel = rectOf(page);
    if (wiped && open) paint(); // a resized canvas is empty: never let that be seen
    wake();
  }

  // ---- Movement.
  const tweens = new Set();
  let rate = 1,
    raf = 0,
    last = 0;
  const tween = (ms, fn, ease = inOut, wait = 0) =>
    new Promise((done) => {
      if (calm() || !back) {
        fn(1);
        wake();
        return done();
      }
      tweens.add({ t: -wait, ms, fn, ease, done });
      wake();
    });
  const wake = () => {
    if (back && !gone) raf ||= requestAnimationFrame(frame);
  };
  function frame(time) {
    raf = 0;
    const speed = taste.speed,
      dt = clamp(last ? time - last : 16, 1, 40); // never 0: two frames may carry the same time
    let moving = false;
    last = time;
    for (const w of tweens) {
      w.t += dt * rate * (speed || 400);
      if (w.t < 0) continue;
      const t = Math.min(1, w.t / w.ms);
      w.fn(w.ease(t), t);
      if (t === 1) {
        tweens.delete(w);
        w.done();
      }
    }
    for (const b of books) {
      if (calm()) {
        b.pop = b.to;
        b.speed = 0;
        continue;
      }
      for (let i = 0; i < 4; i++) {
        b.speed += ((b.to - b.pop) * 115 - b.speed * 15.5) * ((dt * speed) / 4000);
        b.pop += b.speed * ((dt * speed) / 4000);
      }
      if (Math.abs(b.to - b.pop) + Math.abs(b.speed) * 0.02 > 0.002) moving = true;
      else {
        b.pop = b.to;
        b.speed = 0;
      }
    }
    sway(dt * (speed || 1));
    paint();
    if (tweens.size || moving) wake();
    else last = 0;
  }

  // ---- One book, anywhere between its place on the shelf (k 0) and the open page below (k 1).
  function place(b) {
    const k = b.k,
      at = b.at,
      p = b.pop * (1 - k),
      out = smooth(k / 0.3),
      arc = Math.sin(Math.PI * k),
      grow = at.h / b.h,
      r = b.panel || at;
    const eye = [
      lerp(b.shelfX ?? view.w / 2, r.x + r.w / 2, k),
      lerp(-at.y - at.h + b.h + 165, -r.y - r.h - 40, k),
      lerp(900, 2300, k),
    ];
    const size = [lerp(grow, r.w / DEPTH, k), lerp(grow, r.h / b.h, k), lerp(at.w / b.u, THICK / b.u, k)];
    const x = lerp(at.x + at.w / 2 + b.side * 4 * (1 - k), r.x, k);
    const y =
      lerp(-at.y - at.h, -r.y - r.h, k) +
      24 * p +
      34 * Math.sin(Math.PI * Math.min(1, k * 2)) * (k < 0.5 ? 1 : 0) +
      34 * (1 - b.in);
    const turn = (Math.PI / 2) * (1 - smooth((k - 0.1) / 0.85)) - 0.68 * p;
    const base = M.all(
      M.move(x, y, 80 * p + (b.low ? 60 : 190) * arc * (0.35 + 0.65 * out) + 40 * (1 - b.in)),
      M.rz(0.16 * (1 - b.in) - 0.09 * arc),
      M.rx(-0.05 * p + 0.16 * arc),
      M.ry(turn),
    );
    return { base, size, eye, grown: M.size(...size) };
  }
  // On the page a book is built afresh for every pose; on the shelf and in the air it is a closed book, only scaled.
  function shapeNow(b, p) {
    if (b.k < 1 || b.fly)
      return { ...b.shape, at: M.mul(p.base, p.grown), front: M.mul(p.base, M.move(0, 0, (b.u / 2) * p.size[2])) };
    const key = [b.lid, ...p.size].join();
    if (b.pose !== key) {
      b.pose = key;
      b.model = bookAt(b, b.lid, ...p.size);
    }
    const { k } = b.model;
    return {
      ...b.model,
      live: true,
      at: p.base,
      front: M.all(p.base, M.move(k.F[0], 0, k.F[1]), M.ry(-k.turn), M.move(0, 0, k.tb)),
    };
  }
  // What stands on the shelves, as the lamp sees it: books shade their neighbours, the wood, and whatever is behind them.
  function shelfLight() {
    if (!planks.length) return;
    const list = props.map((p) => [p.shape, propAt(p)]);
    for (const b of books)
      if (b.at && b.shown && b.in > 0.01 && (b.k < 1 || b.fly)) {
        const m = shapeNow(b, place(b));
        list.push([m.cover, m.at], [m.pages[0], m.at], [m.pages[1], m.at]);
      }
    const x0 = Math.min(...planks.map((p) => p.x)),
      x1 = Math.max(...planks.map((p) => p.x + p.w)),
      y1 = -Math.min(...planks.map((p) => p.y)) + 190,
      y0 = -Math.max(...planks.map((p) => p.y)) - 30;
    const w = x1 - x0,
      h = y1 - y0,
      deep = 260,
      rx = (w * 0.782 + deep * 0.624) / 2,
      ry = (w * 0.413 + h * 0.749 + deep * 0.518) / 2;
    back.lamp(list, lampAt([(x0 + x1) / 2, (y0 + y1) / 2, 0], rx, ry, 700), Math.max(rx, ry) > 330 ? 2048 : 1024);
  }
  const propAt = (p) => M.all(M.move(p.x + p.w / 2, -p.y - p.h, -14), M.size(p.h));
  function paintBook(b, layer) {
    if (!b.at || b.in <= 0.01) return;
    const air = b.fly || (b.k > 0 && b.k < 1),
      dark = layer === back && !b.k ? 0.7 : 0,
      turning = b.k === 1 && !air && (b.lid < 1 || !!b.leaves);
    if (air ? layer !== front : !turning && layer !== back) return;
    const p = place(b),
      m = shapeNow(b, p),
      name = (n) => (m.live ? n : undefined),
      paper = (n) => ({ soft: b.k ? 1 : 0.35, dark, blur: BLUR, push: 1.6, live: name(n) });
    // While it opens, the whole book is in both pictures; the upper one leaves the right page clear, so its words show through without a seam.
    layer.mesh(m.pages[0], m.at, p.eye, { ...paper('right'), alpha: turning && layer === front ? 0 : 1 });
    layer.mesh(m.pages[1], m.at, p.eye, paper('left'));
    layer.mesh(m.cover, m.at, p.eye, { live: name('cover'), dark, blur: BLUR, push: 1.6 });
    const leaves =
      m.live && layer === front && b.leaves
        ? b.leaves
            .map((a, i) => a > 0 && a < 1 && [leafOf(b, m.k, a, i, p.size[0], p.size[1]), p.base, `leaf${i}`])
            .filter(Boolean)
        : [];
    for (const [data, at, live] of leaves) layer.mesh(data, at, p.eye, { live, soft: 1 });
    if (b.k < 0.7) {
      // The name runs down the spine.
      const h = 20.5 * Math.min(p.size[1], p.size[2] * 1.4),
        down = new Float32Array([0, (-h * CELL[0]) / CELL[1], 0, 0, 0, 0, h, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
      layer.word(
        b.name,
        M.all(p.base, M.move(-(b.u * 0.2 + 1.9) * p.size[0], b.h * 0.5 * p.size[1], 0), down),
        p.eye,
        b.ink,
        clamp((0.55 - b.k) * 4) * (1 - smooth(b.pop * 1.5 - 0.3)),
      );
    }
    if (b.lid < 0.55 && (b.pop > 0.02 || b.k > 0)) {
      const one = Math.min(p.size[0], p.size[1]),
        mid = (y) => M.mul(m.front, M.move((p.size[0] * DEPTH) / 2, p.size[1] * b.h * y, 1.2 * p.size[2])),
        wide = (h) => M.size((h * one * CELL[0]) / CELL[1], h * one);
      layer.mesh(relief(b.month), M.mul(mid(0.47), M.size(56 * one, 56 * one, 26 * one)), p.eye);
      layer.word(b.name, M.mul(mid(0.845), wide(21)), p.eye, b.ink);
      layer.word(b.says, M.mul(mid(0.115), wide(15)), p.eye, b.ink);
    }
    if (turning && layer === front)
      front.shadowOn([m.pages[0], m.at, 'right'], [[m.pages[1], m.at, 'left'], ...leaves], 0, p.eye, 0.1, 0.3);
    if (b.k > 0 && !(turning && layer === front))
      layer.shadow([[m.cover, m.at, name('cover')]], -THICK / 2 - 1, p.eye, 0.09 * smooth((b.k - 0.25) * 2.4), 0.26);
  }

  // ---- The quill. `home` 1: it sticks in the closed newest book; 0: it is in somebody's hand, or resting on the page.
  const quill = { x: 0, y: 0, z: 0, rx: 0.6, rz: -0.5, s: 0.5, home: 1, vx: 0, vy: 0, px: 0, py: 0, sx: 0, sy: 0 };
  const stuck = () => {
    const p = place(CURRENT),
      [x, y, z] = M.at(
        p.base,
        DEPTH * 0.42 * p.size[0],
        CURRENT.h * lerp(0.8, 0.3, smooth(CURRENT.k * 1.6 - 0.3)) * p.size[1],
        0,
      );
    return { x, y, z, rx: 0.1, rz: -0.2, s: lerp(0.56, 1, CURRENT.k) };
  };
  const resting = () => {
    const r = CURRENT.panel;
    return { x: r.x + r.w - 142, y: -(r.y + r.h - 34), z: 5, rx: 0.08, rz: -1.24, s: 0.78 };
  };
  const pose = () =>
    quill.home
      ? Object.fromEntries(Object.entries(stuck()).map(([k, v]) => [k, lerp(quill[k], v, quill.home)]))
      : quill;
  // The feather lags behind the hand.
  function sway(dt) {
    const q = quill,
      f = 1 - Math.pow(0.988, dt),
      vx = (q.x - q.px) / dt,
      vy = (q.y - q.py) / dt;
    q.px = q.x;
    q.py = q.y;
    q.vx = lerp(q.vx, clamp(vx, -1, 1), f);
    q.vy = lerp(q.vy, clamp(vy, -1, 1), f);
    q.sx = -q.vx * 0.42;
    q.sy = q.vy * 0.8;
  }
  const quillModel = (q) =>
    M.all(
      M.move(q.x, q.y, q.z),
      M.rz(q.rz + (quill.home ? 0 : quill.sx)),
      M.rx(q.rx + (quill.home ? 0 : quill.sy)),
      M.ry(-0.35),
      M.size(q.s),
    );
  function moveQuill(to, ms, high = 40) {
    const from = { ...pose() };
    Object.assign(quill, from, { home: 0, px: from.x, py: from.y });
    return tween(
      ms,
      (t) => {
        for (const k of ['x', 'y', 'z', 'rx', 'rz', 's']) quill[k] = lerp(from[k], to[k], t);
        quill.z += Math.sin(Math.PI * t) * high;
      },
      soft,
    );
  }

  // ---- Writing the latest chapter's title.
  let writing = 0,
    inked = null;
  async function write() {
    const title = page.querySelector('.lib-pen'),
      mine = ++writing;
    inked = title && inkInto(title);
    if (calm() || !back) {
      inked?.to(1);
      if (back) Object.assign(quill, resting(), { home: 0 });
      return wake();
    }
    if (!inked?.start) return moveQuill(resting(), PACE.lift, 60);
    const r = rectOf(title),
      ink = inked,
      hand = { rx: 0.62, rz: -0.66, s: 0.74 }; // upright enough to keep off the date
    await moveQuill({ x: r.x + ink.start[0], y: -(r.y + ink.start[1]), z: 1, ...hand }, PACE.lift, 60);
    if (mine !== writing) return;
    await tween(
      ink.lasts,
      (_, t) => {
        if (mine !== writing) return;
        const p = ink.to(t);
        quill.x = r.x + p[0];
        quill.y = -(r.y + p[1]);
        quill.z = 1 + p[2];
        quill.rz = -0.66 + 0.05 * Math.sin(t * 37);
        quill.rx = 0.62 + 0.05 * Math.sin(t * 23);
      },
      line,
    );
    if (mine !== writing) return;
    ink.to(1);
    await moveQuill(resting(), PACE.rest, 46);
    if (!busy) rate = 1;
  }
  function stopWriting() {
    writing++;
    inked?.to(1);
    inked = null;
  }

  // ---- Opening and closing.
  let open = null,
    busy = false,
    next = null,
    showing = false;
  function lay(b) {
    fill(b);
    const title = page.querySelector('.lib-pen');
    if (title && back && !calm()) pencil(title);
    layout();
    return b && rectOf(page);
  }
  const mark = () => {
    for (const b of books) buttonOf(b).ariaCurrent = b === open ? 'true' : null;
  };
  const hush = (yes) => (yes ? (page.dataset.hush = '') : delete page.dataset.hush);
  async function enter(b, here) {
    b.panel = lay(b);
    hush(true);
    b.fly = true;
    b.to = 0;
    b.landed = 0;
    mark();
    if (!here) await tween(PACE.fly, (t) => (b.k = t), soft);
    b.k = 1;
    hush(false);
    b.fly = false;
    b.leaves = [0, 0];
    const turn = (i) => tween(PACE.leaf, (t) => (b.leaves[i] = t), soft, 420 + i * PACE.follow);
    if (leftWide) tween(800, (t) => (b.landed = t), outBack, PACE.leaf + PACE.follow + 260);
    else b.landed = 1; // on a phone it is already on the page the leaves uncover
    await Promise.all([tween(PACE.lid, (t) => (b.lid = t), soft), turn(0), turn(1)]);
    b.leaves = null;
    b.lid = 1;
    wake();
    if (b.current) write();
  }
  async function leave(b) {
    stopWriting();
    if (b.current) {
      const from = { ...quill };
      tween(
        500,
        (t) => {
          Object.assign(quill, from);
          quill.home = Math.max(0.0001, t);
        },
        soft,
      );
    }
    tween(360, (t) => (b.landed = 1 - t), soft);
    await tween(PACE.close, (t) => (b.lid = 1 - t), soft, b.current ? 320 : 0);
    b.lid = 0;
    b.fly = b.low = true;
    hush(true);
    return async () => {
      const away = !b.shown;
      await tween(
        PACE.home,
        (t) => {
          b.k = 1 - t;
          if (away) b.in = 1 - smooth((t - 0.4) / 0.6);
        },
        soft,
      );
      b.k = 0;
      b.in = 1;
      b.fly = b.low = false;
      wake();
    };
  }
  async function settled() {
    busy = false;
    rate = 1;
    if (!next || gone) return;
    const [b, everything] = next;
    next = null;
    go(b, everything);
  }
  async function go(b, everything = false) {
    if (busy) {
      next = [b, everything];
      rate = 3.5;
      return;
    }
    if (b === open && everything === showing) return;
    busy = true;
    const old = open,
      home = old && (await leave(old));
    open = b;
    if (showing !== everything) {
      all((showing = everything));
      scrollTo(0, 0);
      if (!b) lay(null);
      layout();
      if (everything)
        books
          .filter((o) => o.year < newest)
          .reverse()
          .forEach(arrive);
    }
    const returning = home?.();
    if (b) {
      if (returning) await tween(PACE.clear, () => {}, line);
      await enter(b);
    }
    await returning;
    mark();
    settled();
  }
  const arrive = (b, i) => {
    b.in = 0;
    return tween(PACE.arrive, (t) => (b.in = t), outBack, 60 + i * PACE.stagger);
  };

  // ---- Painting a frame.
  function paint() {
    if (!planks.length) return;
    shelfLight();
    for (const layer of [back, front]) {
      layer.clear();
      if (layer === back) {
        for (const p of planks) {
          const eye = [p.x + p.w / 2, -p.y + 300, 900];
          back.blob(M.all(M.move(p.x + p.w / 2, -p.y - 30, -4), M.size(p.w * 1.02, 26, 1)), eye, 0.32);
          back.mesh(p.shape, M.move(p.x, -p.y), eye, { dark: 0.78, blur: BLUR, push: 1 });
          back.word(
            `${p.year}`,
            M.all(M.move(p.x + 36, -p.y - 13, 15.5), M.size((19 * CELL[0]) / CELL[1], 19)),
            eye,
            hex('#3a2715'),
          );
        }
        for (const b of books)
          if (b.shown && !b.k && b.in > 0.1)
            back.blob(
              M.all(
                M.move(b.at.x + b.at.w / 2 + 5, -b.at.y - b.at.h + 0.5, -46),
                M.rx(-Math.PI / 2),
                M.size(b.at.w * 1.9, 150, 1),
              ),
              [b.shelfX, -b.at.y - b.at.h + b.h + 165, 900],
              0.2 * b.in * (1 - 0.5 * b.pop),
            );
        for (const p of props)
          back.mesh(p.shape, propAt(p), [p.x + p.w / 2 - 120, -p.y + 160, 900], { dark: 0.6, blur: BLUR, push: 1.4 });
      }
      for (const b of books) paintBook(b, layer);
      if (open && open.k === 1 && layer === back && open.landed > 0) landscape(open);
      const free = !quill.home,
        both = CURRENT.k === 1 && CURRENT.lid < 1;
      if (
        (free || CURRENT.fly ? layer === front : both || layer === back) &&
        CURRENT.in > 0.5 &&
        CURRENT.at &&
        (CURRENT.shown || CURRENT.k)
      ) {
        const eye = place(CURRENT).eye,
          m = quillModel(pose());
        if (free) front.softly([[QUILL, m]], 0.4, eye, 0.18, 0.5);
        layer.mesh(QUILL, m, eye);
      }
    }
  }
  // The month's little landscape, standing on the page.
  function landscape(b) {
    const r = b.panel,
      big = leftWide ? r.w * 0.5 : 54,
      s = big * Math.max(0, b.landed),
      x = leftWide ? r.x - r.w * 0.5 - THICK * 0.8 : r.x + r.w - 60,
      y = leftWide ? -r.y - r.h * 0.5 : -r.y - 48,
      eye = place(b).eye;
    const m = M.all(M.move(x, y, s * 0.24), M.ry(-0.32 + (1 - b.landed) * 2.4), M.size(s, s, s * 0.6));
    if (leftWide) {
      const land = M.all(M.move(x, y, 2), M.size(s * 0.8, s, s * 0.5));
      back.softly([[hill(b.month), land]], 0.4, eye, 0.1, 0.5);
      back.mesh(hill(b.month), land, eye);
    }
    back.softly([[motif(b.month), m]], 0.6, eye, 0.14, 0.5);
    back.mesh(motif(b.month), m, eye);
  }

  // ---- Hands.
  const lift = (b, on) => {
    const row = books.filter((o) => o.year === b.year),
      i = row.indexOf(b);
    if (b === open) on = false;
    b.to = on ? 1 : 0;
    row.forEach((o, j) => (o.side = on ? Math.sign(j - i) * Math.max(0, 1 - Math.abs(j - i) / 4) : 0));
    wake();
  };
  for (const b of books) {
    const el = buttonOf(b),
      on = (name, fn) => el.addEventListener(name, fn);
    on('pointerenter', (e) => e.pointerType === 'mouse' && lift(b, true));
    on('pointerleave', () => lift(b, false));
    on('pointerdown', () => lift(b, true));
    on('pointercancel', () => lift(b, false));
    on('pointerup', (e) => e.pointerType !== 'mouse' && lift(b, false));
    on('focus', () => el.matches(':focus-visible') && lift(b, true));
    on('blur', () => lift(b, false));
    on('click', () => {
      lift(b, false);
      go(b === open && !b.current ? CURRENT : b);
    });
  }
  // A tap anywhere while the book opens or the quill writes hurries it along.
  page.addEventListener('pointerdown', () => (rate = Math.max(rate, 4)));

  const watch = new ResizeObserver(layout);
  if (back) {
    back.again = front.again = wake;
    // Letters that arrive late still get onto the spines.
    letters.fonts.then(
      () => {
        if (gone) return;
        letters.draw();
        back.words();
        front.words();
        wake();
      },
      () => {},
    );
  }

  open = CURRENT;
  CURRENT.k = CURRENT.in = 1;
  CURRENT.panel = lay(CURRENT);
  hush(true);
  watch.observe(app);
  books
    .filter((b) => b !== CURRENT)
    .reverse()
    .forEach(arrive);
  busy = true;
  tween(500, () => {}, line)
    .then(() => enter(CURRENT, true))
    .then(settled);

  return {
    showAll: (everything) => go(everything ? null : CURRENT, everything),
    leave() {
      gone = true;
      writing++;
      cancelAnimationFrame(raf);
      watch.disconnect();
      back?.end();
      front?.end();
    },
  };
}
