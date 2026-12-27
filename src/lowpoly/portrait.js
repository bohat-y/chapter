// Paints low-poly people. One hidden drawing surface paints everybody; each picture on the
// page is a plain canvas that receives a copy, so a hundred notes cost no more than ten faces.
import { M, painter, lampAt } from './draw.js';
import { clamp, smooth } from './shapes.js';
import { LOOKS, carve } from './people.js';
import { HOLLOWS } from './hollows.js';

const INK = '#2f2a26';
const dpr = () => Math.min(devicePixelRatio || 1, 3);
const studio = document.createElement('canvas');
const mask = document.createElement('canvas').getContext('2d');
const brush = painter(studio);
let room = 200; // the largest picture so far, in pixels

const carved = {};
export const known = (key) => !!carved[key];
const partsOf = (key) => (carved[key] ||= carve(key, Object.keys(LOOKS).indexOf(key) * 7 + 3, HOLLOWS[key]));

export const works = !!brush;
// After the phone took the drawing surface away and gave it back, everything is painted again.
export const onagain = (fn) => brush && (brush.again = fn);

// How a picture `size` pixels tall is framed. Standing people fill the same box as the ink
// drawings, with their edge at 0.94 of it; the table's own line shows just below.
// `above` is room for tall hair and for hopping; a little is kept below for the hands too.
export function frame(size, round) {
  if (round)
    return {
      w: size,
      h: size,
      unit: 0.0177 * size,
      edge: 1.372 * size,
      hands: 0,
      line: size < 34 ? 0.8 : 0.95,
      above: 0,
    };
  const above = Math.round(0.16 * size + 3);
  return {
    w: 1.13 * size,
    h: 1.26 * size + 2 + above,
    unit: 0.01105 * size,
    edge: 1.053 * size - 0.8 + above,
    hands: 1,
    line: size < 62 ? 0.95 : 1.2,
    above,
  };
}

// Pictures of people at rest, kept to be copied.
const rested = new Map();
const atRest = (pose) => !Object.values(pose).some((v) => Math.abs(v) > 0.001);

export function portrait(canvas, key, { w, h, unit, edge, hands, line, above }, pose, shade = '') {
  if (brush.lost()) return false; // keep the picture that is there
  const D = dpr(),
    W = Math.round(w * D),
    H = Math.round(h * D);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.style.marginTop = `${-above}px`;
  }
  const c = canvas.getContext('2d');
  const name = atRest(pose) && [key, W, H, shade].join();
  if (name && rested.has(name)) {
    c.clearRect(0, 0, W, H);
    c.drawImage(rested.get(name), 0, 0);
    return true;
  }
  room = Math.max(room, Math.ceil(Math.max(w, h) / 40) * 40);
  brush.fit(room, room, D);
  brush.clear();

  const { yaw = 0, nod = 0, tilt = 0, blink = 0, rise = 0, lean = 0, glance = 0 } = pose;
  const p = partsOf(key),
    x = w / 2,
    small = unit < 0.75 ? M.size(1.12, 1.25, 1) : M.size(1);
  const eye = [x, -edge + 62 * unit, 520 * unit];
  // Sitting up stretches the body a little; it never leaves the edge.
  const body = M.all(
    M.move(x, -edge + Math.min(0, rise) * unit, 0),
    M.size(unit, unit * (1 + Math.max(0, rise) / 27), unit),
    M.rz(lean * 0.5),
    M.ry(yaw * 0.22),
  );
  const head = M.all(
    M.move(x, -edge + rise * unit, 0),
    M.size(unit),
    M.rz(lean * 0.5),
    M.move(0, 27, 0),
    M.ry(yaw),
    M.rz(tilt),
    M.rx(nod),
    M.move(0, -27, 0),
  );
  const eyes = M.all(head, M.move(glance, 48, 0), M.size(1, 1 - 0.88 * clamp(blink), 1), small);
  const grip = smooth((rise + 34) / 24);
  const arms = M.all(M.move(x, -edge, 0), M.size(unit * Math.max(0.01, grip)));
  const holds = hands && grip > 0.02;
  const light = { dark: unit < 0.75 ? 0.6 : 0.86, blur: 1.5, push: 1.1 * unit };

  brush.lamp(
    [[p.body, body], [p.head, head], ...(holds ? [[p.hands, arms]] : [])],
    lampAt([x, -edge + 38 * unit, 0], 62 * unit, 62 * unit, 80 * unit),
    512,
  );
  brush.mesh(p.body, body, eye, light);
  brush.mesh(p.head, head, eye, light);
  if (p.glass) brush.mesh(p.glass, head, eye);
  brush.mesh(p.eyes, eyes, eye);

  // Nobody shows below the edge they sit behind; only their hands lie on it.
  const E = Math.min(H, Math.ceil(edge * D));
  c.clearRect(0, 0, W, H);
  // The silhouette, in one colour.
  const cut = (tall, colour) => {
    if (mask.canvas.width !== W || mask.canvas.height !== H) {
      mask.canvas.width = W;
      mask.canvas.height = H;
    }
    mask.globalCompositeOperation = 'copy';
    mask.drawImage(studio, 0, 0, W, tall, 0, 0, W, tall);
    mask.globalCompositeOperation = 'source-in';
    mask.fillStyle = colour;
    mask.fillRect(0, 0, W, H);
  };
  // An ink line round each of them, as round everything on the table.
  const put = (tall) => {
    cut(tall, INK);
    for (let i = 0; i < 12; i++)
      c.drawImage(mask.canvas, Math.cos((i * Math.PI) / 6) * line * D, Math.sin((i * Math.PI) / 6) * line * D);
    c.drawImage(studio, 0, 0, W, tall, 0, 0, W, tall);
  };
  c.save();
  c.beginPath();
  c.rect(0, 0, W, E);
  c.clip();
  if (shade) {
    cut(E, shade);
    c.drawImage(mask.canvas, 5.6 * unit * D, -2.4 * unit * D);
  }
  put(E);
  c.restore();
  // The arms lie on the edge and throw a small flat shadow on it.
  if (holds) {
    brush.clear();
    brush.mesh(p.hands, arms, eye, light);
    cut(H, 'rgb(74 44 16)');
    c.save();
    c.beginPath();
    c.rect(0, E, W, H - E);
    c.clip();
    c.globalAlpha = 0.17;
    for (const [a, b] of [
      [1, 1.3],
      [1.9, 2.3],
      [2.8, 3.3],
    ])
      c.drawImage(mask.canvas, a * D, b * D);
    c.restore();
    put(H);
  }
  if (name) {
    const copy = document.createElement('canvas');
    copy.width = W;
    copy.height = H;
    copy.getContext('2d').drawImage(canvas, 0, 0);
    if (rested.size > 60) rested.delete(rested.keys().next().value);
    rested.set(name, copy);
  }
  return true;
}
