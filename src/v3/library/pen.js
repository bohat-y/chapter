// Handwriting: real pen strokes, thick going down and thin going up, with the place of the
// nib known at every moment.
import { clamp, lerp } from '../lowpoly/shapes.js';
import { HAND } from './hand.js';

// How large to write (a title longer than fits at SMALL goes onto two lines), and in font
// units the space before the first letter and from one line to the next.
const LARGE = 0.04, SMALL = 0.031, SPACE = 40, LINE = 960;
const soft = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
const widthOf = (text) => [...text].reduce((sum, c) => sum + HAND[c][0], 0);

// Words the pen can write: it knows the Latin letters, and only so many fit.
export const canWrite = (text) => text.length <= 64 && [...text].every((c) => HAND[c]);

function linesOf(text, width) {
  if ((widthOf(text) + 200) * SMALL <= width) return [text];
  const lines = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && (widthOf(longer) + 200) * LARGE <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

// Every point the nib passes: x, y, height above the paper, thickness, effort, time.
function strokes(text, width) {
  const lines = linesOf(text, width), k = Math.min(LARGE, ...lines.map((l) => width / (widthOf(l) + 200))), path = [];
  let pen = null;
  lines.forEach((words, row) => {
    let x = SPACE;
    for (const c of words) {
      const [advance, ...parts] = HAND[c];
      for (const part of parts) {
        const v = part.split(' ').map(Number), p = [];
        for (let i = 0; i < v.length; i += 2) p.push([(x + v[i]) * k, (800 + row * LINE - v[i + 1]) * k]);
        if (pen) {
          const d = Math.hypot(p[0][0] - pen[0], p[0][1] - pen[1]), steps = Math.round(5 + Math.min(d, 60) * 0.5);
          for (let i = 1; i <= steps; i++) path.push([lerp(pen[0], p[0][0], soft(i / steps)), lerp(pen[1], p[0][1], soft(i / steps)), Math.sin((Math.PI * i) / steps) * (3 + Math.min(d, 60) * 0.22), 0, 0.9]);
        }
        const at = (i) => p[clamp(i, 0, p.length - 1)];
        for (let i = 0; i < p.length - 1; i++) {
          const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], far = Math.hypot(c[0] - b[0], c[1] - b[1]), steps = Math.max(1, Math.round(far / 0.9));
          const down = clamp((c[1] - b[1]) / (far || 1));
          for (let s = 1; s <= steps; s++) {
            const t = s / steps, q = [0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3));
            path.push([q[0], q[1], 0, 1.05 + 1.25 * down, 1]);
          }
        }
        pen = p.at(-1);
      }
      x += advance;
    }
  });
  for (let i = 2; i < path.length; i++) if (path[i][3]) path[i][3] = lerp(path[i - 1][3] || path[i][3], path[i][3], 0.3); // no sudden change of pressure
  let time = 0;
  for (const p of path) p[5] = time += p[4];
  return { path, time, k, rows: lines.length };
}

// Prepares a canvas for its words; `to(time)` writes on up to that moment and says where the nib is.
export function inkInto(canvas) {
  const dpr = Math.min(devicePixelRatio || 1, 3), w = canvas.clientWidth, { path, time, k, rows } = strokes(canvas.dataset.text, w);
  const h = Math.ceil((1090 + (rows - 1) * LINE) * k);
  canvas.style.height = `${h}px`;
  canvas.style.verticalAlign = `${800 * k - h}px`; // the first line stands level with the number and the date
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  c.strokeStyle = '#293d35';
  c.lineCap = 'round';
  let done = 0;
  return {
    canvas,
    start: path[0],
    time,
    to(now) {
      while (done < path.length && path[done][5] <= now) {
        const a = path[done - 1], b = path[done];
        if (a && b[3] && (a[3] || !b[2])) {
          c.lineWidth = b[3];
          c.beginPath();
          c.moveTo(a[0], a[1]);
          c.lineTo(b[0], b[1]);
          c.stroke();
        }
        done++;
      }
      return path[Math.min(done, path.length - 1)];
    },
  };
}
