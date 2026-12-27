// Choices that belong to this device only: how people are drawn, how fast things move, how
// large the words are, and what the notebook does while you talk. Kept in the browser, never
// sent anywhere.
import { storage } from './session.js';

export const SPEEDS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];
export const SIZES = [
  ['small', 'Small', 0.9],
  ['normal', 'Normal', 1],
  ['large', 'Large', 1.18],
  ['huge', 'Largest', 1.4],
];
// On unless you turn them off; `awake` is off unless you turn it on.
const SWITCHES = { verses: true, suggest: true, tell: true, drift: true, awake: false };
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const chosen = (key) => storage.get('chapter.' + key) ?? SWITCHES[key];

class Taste {
  people = $state(storage.get('chapter.people') === 'low' ? 'low' : 'ink');
  speed = $state(SPEEDS.includes(storage.get('chapter.speed')) ? storage.get('chapter.speed') : 1);
  size = $state(SIZES.some(([id]) => id === storage.get('chapter.size')) ? storage.get('chapter.size') : 'normal');
  verses = $state(chosen('verses')); // the passage itself under a note that mentions one
  suggest = $state(chosen('suggest')); // offer to look for verses
  tell = $state(chosen('tell')); // say when others write
  drift = $state(chosen('drift')); // the books and crosses on the wall move
  awake = $state(chosen('awake')); // keep the screen on during a gathering
  quiet = $state(quiet.matches); // the phone itself asks for no motion

  constructor() {
    quiet.addEventListener('change', () => (this.quiet = quiet.matches));
    this.#apply();
  }
  draw(people) {
    this.#keep('people', people);
  }
  pace(speed) {
    this.#keep('speed', speed);
  }
  read(size) {
    this.#keep('size', size);
  }
  turn(key, on) {
    this.#keep(key, on);
  }
  #keep(key, value) {
    this[key] = value;
    storage.set('chapter.' + key, value);
    this.#apply();
  }
  // Scenes and people follow the speed exactly. Buttons and sheets (`--brisk`) may get
  // quicker but never slower: waiting for a button is no fun at any speed.
  #apply() {
    const root = document.documentElement;
    const slow = this.speed ? 1 / this.speed : 1;
    root.style.setProperty('--slow', slow);
    root.style.setProperty('--brisk', Math.min(1, slow));
    root.style.setProperty('--read', SIZES.find(([id]) => id === this.size)[2]);
    root.classList.toggle('still', !this.speed);
  }
}
export const taste = new Taste();

// Nothing should move: the phone says so, or the person does.
export const calm = () => taste.quiet || !taste.speed;
// How long something takes at the chosen speed, in milliseconds.
export const lasts = (ms) => (taste.speed ? ms / taste.speed : ms);
export const briskly = (ms) => Math.min(ms, lasts(ms));
export const speedName = (speed) => (speed === 1 ? 'Normal' : speed ? `${speed}×` : 'Off');

// Keeps the screen on while `on()` says so. Browsers let go of it when you look away.
export const canStayAwake = 'wakeLock' in navigator;
export function stayAwake(on) {
  $effect(() => {
    if (!canStayAwake || !on()) return;
    let lock,
      over = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (over) lock.release();
      } catch {} // a nearly empty battery may refuse
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      lock?.release();
      document.removeEventListener('visibilitychange', hold);
    };
  });
}
