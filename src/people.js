// The companions: ten people drawn in ink (src/figures.js), the same at every size.
import { PERSONAS, PERSONA_NAMES } from '../shared/state.js';
import { calm } from './taste.svelte.js';

// A pleasing order for choosing: neighbours look as different as possible.
export const CHOICES = [
  'lewis',
  'perpetua',
  'peter',
  'dorothy',
  'augustine',
  'corrie',
  'chesterton',
  'monica',
  'francis',
  'mary',
].filter((p) => PERSONAS.includes(p));
export const nameOfPersona = (p) => PERSONA_NAMES[p] ?? '';

// The example's invented people were stored when there were only four faces to choose from.
const SAMPLES = { 'sample-mara': 'dorothy', 'sample-leah': 'perpetua', 'sample-jonah': 'peter' };
export function look(member) {
  if (!member) return { persona: 'lewis', image: '' };
  return {
    persona: SAMPLES[member.id] ?? (PERSONAS.includes(member.persona) ? member.persona : 'lewis'),
    image: member.image || '',
  };
}

// Start newcomers on someone nobody has picked yet.
export function freeChoice(members = []) {
  const used = new Map();
  for (const m of members) {
    const { persona } = look(m);
    used.set(persona, (used.get(persona) ?? 0) + 1);
  }
  const uses = (p) => used.get(p) ?? 0;
  const least = Math.min(...CHOICES.map(uses));
  let open = CHOICES.filter((p) => uses(p) === least);
  // People often join in the same moment, so never funnel them all into the last free face.
  if (open.length < 4) open = CHOICES.filter((p) => uses(p) <= least + 1);
  return open[Math.floor(Math.random() * open.length)];
}

export { calm } from './taste.svelte.js';

// Now and then someone on screen blinks, or looks to the side.
export function startBlinking() {
  let timer;
  const tick = () => {
    timer = setTimeout(tick, 700 + Math.random() * 1900);
    if (document.hidden || calm()) return;
    const seen = [...document.querySelectorAll('.fig')].filter((f) => {
      const r = f.getBoundingClientRect();
      return r.width && r.bottom > 0 && r.top < innerHeight;
    });
    const one = seen[Math.floor(Math.random() * seen.length)];
    if (!one) return;
    const [act, ms] = Math.random() < 0.7 ? ['blink', 130] : [Math.random() < 0.5 ? 'left' : 'right', 1100];
    one.classList.add(act);
    one.dispatchEvent(new CustomEvent('glance', { detail: act })); // low-poly people listen for this
    setTimeout(() => one.classList.remove(act), ms);
  };
  tick();
  return () => clearTimeout(timer);
}
