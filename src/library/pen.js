// The quill writes a title in the page's own letters. The words are ordinary text and stand
// there from the start, faint as pencil; the ink follows the nib over them, so any alphabet
// and any length will do. (In style.css, `.writing` has the pencil and the ink above it.)
import { lerp } from '../lowpoly/shapes.js';

const soft = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
const EACH = 185,
  LEAST = 1500,
  MOST = 5200; // milliseconds for a letter, and for a title

// Where every letter stands, row by row, in the title's own pixels.
function lettersOf(title) {
  const text = [...title.childNodes].find((n) => n.data?.trim()),
    box = title.getBoundingClientRect(),
    range = document.createRange(),
    rows = [];
  const c = document.createElement('canvas').getContext('2d'),
    style = getComputedStyle(title);
  c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  let at = 0;
  for (const letter of text?.data ?? '') {
    range.setStart(text, at);
    range.setEnd(text, (at += letter.length));
    const r = range.getBoundingClientRect(),
      m = c.measureText(letter);
    if (!letter.trim() || !r.width) continue;
    if (!rows.length || r.top - box.top > rows.at(-1).top + r.height / 2)
      rows.push({ top: r.top - box.top, bottom: r.bottom - box.top, letters: [] });
    const line = r.top - box.top + m.fontBoundingBoxAscent;
    rows
      .at(-1)
      .letters.push({
        x: r.left - box.left,
        w: r.width,
        high: line - m.actualBoundingBoxAscent,
        low: line + Math.max(0, m.actualBoundingBoxDescent),
      });
  }
  for (const row of rows) row.letters.sort((a, b) => a.x - b.x);
  return rows;
}

// Every point the nib passes: x, y, height above the paper, row, time.
function strokes(rows) {
  const path = [];
  let pen = null,
    time = 0;
  const line = (to, lift, row) => {
    const d = Math.hypot(to[0] - pen[0], to[1] - pen[1]),
      steps = Math.max(2, Math.round(d / 1.5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        s = soft(t);
      path.push([
        lerp(pen[0], to[0], lift ? s : t),
        lerp(pen[1], to[1], s),
        lift * Math.sin(Math.PI * t),
        row,
        (time += d / steps),
      ]);
    }
    pen = to;
  };
  rows.forEach(({ letters }, row) => {
    letters.forEach(({ x, w, high, low }, i) => {
      const from = [x + w * 0.12, high];
      if (!pen) path.push([...(pen = from), 0, row, 0]);
      const last = letters[i - 1],
        gap = !last || x - last.x - last.w > 2;
      line(from, gap ? 5 : 0.8, row);
      // Down, up and down again; narrow letters need only the one stroke.
      if (w < high - low || w < 7) line([x + w * 0.9, low], 0, row);
      else
        for (const [dx, y] of [
          [0.34, low],
          [0.62, high],
          [0.92, low],
        ])
          line([x + w * dx, y], 0, row);
    });
  });
  return path;
}

export const pencil = (title) => {
  title.style.setProperty('--inked', 'polygon(0 0)');
  title.classList.add('writing');
};
// `to(share)`: written up to there, from 0 to 1. Says where the nib is.
export function inkInto(title) {
  const rows = lettersOf(title),
    path = strokes(rows),
    whole = path.at(-1)?.[4] ?? 0;
  const letters = rows.reduce((sum, r) => sum + r.letters.length, 0);
  let i = 0;
  return {
    title,
    start: path[0],
    lasts: Math.min(MOST, Math.max(LEAST, letters * EACH)),
    to(share) {
      if (share >= 1 || !path.length) {
        title.classList.remove('writing');
        return path.at(-1);
      }
      while (i < path.length - 1 && path[i + 1][4] <= share * whole) i++;
      const [x, , , row] = path[i],
        top = row ? rows[row].top : -9,
        below = rows[row + 1]?.top ?? rows[row].bottom + 9;
      title.style.setProperty(
        '--inked',
        `polygon(-9px -9px, 200% -9px, 200% ${top}px, ${x + 0.8}px ${top}px, ${x + 0.8}px ${below}px, -9px ${below}px)`,
      );
      return path[i];
    },
  };
}
