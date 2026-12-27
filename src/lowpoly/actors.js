// How low-poly people move: every turn of the head follows a soft spring. Nothing is
// computed or painted while everybody is at rest.
import { taste, calm } from '../taste.svelte.js';
import { frame, portrait, known, onagain } from './portrait.js';

const STIFF = {
  yaw: [70, 13],
  nod: [110, 13],
  tilt: [80, 12],
  lean: [90, 13],
  rise: [95, 14],
  blink: [900, 60],
  glance: [500, 40],
};
const actors = new Set();
let raf = 0,
  last = 0;
const wake = () => (raf ||= requestAnimationFrame(tick));
onagain(() => {
  for (const a of actors) a.stale = true;
  wake();
});

export function actor(canvas, { key, size, round, shade }, from = {}) {
  const a = { canvas, key, view: frame(size, round), shade, now: {}, speed: {}, to: {}, later: [], stale: true };
  for (const k in STIFF) {
    a.now[k] = from[k] ?? 0;
    a.speed[k] = a.to[k] = 0;
  }
  actors.add(a);
  wake();
  return {
    // Go towards a pose; anything not named stays as it is.
    act(to) {
      Object.assign(a.to, to);
      wake();
    },
    // Several poses, one after the other: [ms from now, pose]. Only the parts named here
    // change their plans: a blink must not stop someone who is still coming up.
    play(...steps) {
      if (calm()) return;
      const parts = new Set(steps.flatMap(([, to]) => Object.keys(to)));
      const kept = a.later.map(({ ms, to }) => ({
        ms,
        to: Object.fromEntries(Object.entries(to).filter(([k]) => !parts.has(k))),
      }));
      a.later = [...kept.filter(({ to }) => Object.keys(to).length), ...steps.map(([ms, to]) => ({ ms, to }))];
      wake();
    },
    settle() {
      a.later = [];
      for (const k in STIFF) a.to[k] = 0;
      wake();
    },
    redraw(size, round, shade) {
      a.view = frame(size, round);
      a.shade = shade;
      a.stale = true;
      wake();
    },
    leave: () => actors.delete(a),
  };
}

function tick(time) {
  raf = 0;
  const still = calm();
  const dt = (Math.min(40, last ? time - last : 16) / 1000) * (taste.speed || 1);
  const steps = Math.ceil(dt / 0.008);
  const began = performance.now();
  last = time;
  let moving = false;
  for (const a of actors) {
    a.later = a.later.filter((l) => {
      l.ms -= dt * 1000;
      if (l.ms <= 0) Object.assign(a.to, l.to);
      return l.ms > 0;
    });
    let live = a.later.length > 0;
    for (const k in STIFF) {
      if (still) {
        if (a.now[k] !== a.to[k]) a.stale = true;
        a.now[k] = a.to[k];
        a.speed[k] = 0;
        continue;
      }
      if (a.now[k] === a.to[k] && !a.speed[k]) continue;
      const [stiff, damp] = STIFF[k];
      for (let i = 0; i < steps; i++) {
        a.speed[k] += ((a.to[k] - a.now[k]) * stiff - a.speed[k] * damp) * (dt / steps);
        a.now[k] += a.speed[k] * (dt / steps);
      }
      if (Math.abs(a.to[k] - a.now[k]) + Math.abs(a.speed[k]) * 0.1 < 0.002) {
        a.now[k] = a.to[k];
        a.speed[k] = 0;
      } else live = true;
      a.stale = true;
    }
    if (a.stale) {
      // Carving someone for the first time takes a moment, so newcomers arrive one per frame.
      if (!known(a.key) && performance.now() - began > 8) live = true;
      else if (portrait(a.canvas, a.key, a.view, a.now, a.shade)) a.stale = false;
    }
    moving ||= live;
  }
  if (moving) wake();
  else last = 0;
}
