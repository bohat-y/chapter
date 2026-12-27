// The companions: flat ink-and-wash portraits drawn in SVG, in the same line weight
// as the icons, so they read as part of the notebook rather than a separate scene.
// One drawing serves three sizes: peeking over the paper's edge, as a note's avatar,
// and as a choice in the welcome and profile sheets.
export const PERSONA_COLORS = {
  lewis: '#8d6a45',
  chesterton: '#8a4145',
  augustine: '#b08a3c',
  peter: '#56708a',
  francis: '#7b5b41',
  monica: '#75617c',
  perpetua: '#b5653e',
  dorothy: '#4f6f5c',
  corrie: '#7d8791',
  mary: '#5f8791',
};
export { PERSONA_NAMES } from '../shared/state.js';
const INK = '#2f2a26';
const SKIN = {
  lewis: '#eec5a3',
  chesterton: '#f0c9a6',
  augustine: '#bf8b62',
  peter: '#e0ab86',
  francis: '#e6b590',
  monica: '#c69468',
  perpetua: '#a87250',
  dorothy: '#f2cdae',
  corrie: '#efc9ab',
  mary: '#e3b08a',
};

// Shared bust: a head on a short neck, and a body that goes on below the edge they sit at
// (y=94), where it is hidden. So whoever breathes, hops or nods never leaves a gap; only the
// hands rest on top.
const EDGE = 94;
const CREAM = '#f3ead8';
const body = (p, wide = 0) =>
  `<path class="fig-body" d="M${16 - wide} 94c0-14 9-22 22-24h${24 + 2 * wide}c13 2 22 10 22 24v31H${16 - wide}z" fill="${PERSONA_COLORS[p]}"/>`;
const neck = (p) =>
  `<path d="M44 62v9q6 4 12 0v-9" fill="${SKIN[p]}"/><path d="M44.9 62v5.2q5.1 3.4 10.2 0V62z" fill="${INK}" fill-opacity=".17" stroke="none"/>`;
const ears = (p, out = 0) => both(`<ellipse cx="${31 - out}" cy="46.5" rx="3.6" ry="5" fill="${SKIN[p]}"/>`);
const head = (p, rx = 19, ry = 21) =>
  `<ellipse cx="50" cy="44" rx="${rx}" ry="${ry}" fill="${SKIN[p]}"/>${both('<ellipse cx="37.5" cy="53" rx="3.6" ry="2.6" fill="#c4553d" fill-opacity=".18" stroke="none"/>')}`;
// Drawn once for the left, mirrored for the right.
const both = (s) => `${s}<g transform="matrix(-1 0 0 1 100 0)">${s}</g>`;
const eyes = `<g class="fig-eyes"><circle cx="43" cy="46.5" r="2.1" fill="${INK}" stroke="none"/><circle cx="57" cy="46.5" r="2.1" fill="${INK}" stroke="none"/></g>`;
// High and light enough that nobody looks cross.
const brows = (y = 39.5, weight = 1.9, color = INK) =>
  both(`<path d="M38.8 ${y}q3.6-2.4 7.6-.9" fill="none" stroke="${color}" stroke-width="${weight}"/>`);
const glasses = `${both('<circle cx="43" cy="46.5" r="5.3" fill="#fffdf7" fill-opacity=".4" stroke-width="1.35"/>')}<path d="M48.3 45.9q1.7-1.2 3.4 0" fill="none" stroke-width="1.35"/>`;
const halfMoons = `${both('<path d="M37.4 50.4h11c0 3.9-2.3 6.1-5.5 6.1s-5.5-2.2-5.5-6.1z" fill="#fffdf7" fill-opacity=".5" stroke-width="1.35"/>')}<path d="M48.4 51q1.6-1 3.2 0" fill="none" stroke-width="1.35"/>`;
const nose = '<path d="M50 48q-2.2 4.4.6 5.2" fill="none"/>';
const smile = (y = 57, w = 4.5) => `<path class="fig-mouth" d="M${50 - w} ${y}q${w} 3.4 ${w * 2} 0" fill="none"/>`;
// Inside a beard: a little skin around the smile, so it reads as a mouth.
const beardMouth = (p, y) =>
  `<path d="M44 ${y - 1}q6-2.4 12 0-.6 5.4-6 5.4t-6-5.4z" fill="${SKIN[p]}" stroke="none"/><path class="fig-mouth" d="M46.2 ${y + 0.4}q3.8 2.8 7.6 0" fill="none"/>`;
const hand = (p, x) => `<path d="M${x - 7} 98.5q0-6 7-6t7 6z" fill="${SKIN[p]}"/>`;
// What is left of the hair beside a bald crown.
const temples = (color) =>
  both(`<path d="M36 29.8c-5.5 3-8 10.2-6.2 18.4 2.5-.4 3.7-2.2 3.7-5 0-5 1.5-8.4 4.4-11.2z" fill="${color}"/>`);

const PARTS = {
  lewis:
    () => `${body('lewis')}<path d="M40 70l10 21 10-21z" fill="${CREAM}"/><path d="M48.4 75.5h3.2l1.2 7.5-2.8 5-2.8-5z" fill="#7d3b34"/>${both('<path d="M40 70l-5.5 1.6 2.8 7.2-2.3 1.7L50 94v-3z" fill="#775636"/>')}<path d="M50 93v32" fill="none"/>${neck('lewis')}${ears('lewis')}${head('lewis', 19.5, 20.5)}
  ${temples('#4c3b2e')}${brows(39.5, 2)}${eyes}${nose}${smile(57, 5)}
  <g class="fig-pipe"><path d="M55.5 58.6q6 .6 11.5 3.6" fill="none" stroke-width="2.6"/><path d="M65.8 54.2h8.6v5.4q-.5 4.8-4.6 4.8-3.6 0-4-4.2z" fill="#a5683a"/></g>`,
  chesterton:
    () => `${body('chesterton', 4)}<path d="M41 70l9 11 9-11z" fill="${CREAM}"/><path d="M37.5 70c2.5 9.5 7.5 14.5 12.5 14.5S60 79.5 62.5 70l4 .6C63.5 82.5 57 89 50 89s-13.5-6.5-16.5-18.4z" fill="#6c3035"/>${neck('chesterton')}<path d="M50 77.5l-6-3.2v6.4zM50 77.5l6-3.2v6.4z" fill="#c9973c" stroke-width="1.5"/>${ears('chesterton', 1.5)}${head('chesterton', 21, 22)}
  <path d="M28 44c-3-17 9-27 24-26 13 0 22 9 20 24-3-7-6-11-11-12-4 5-14 6-21 3-5 2-9 6-12 11z" fill="#6c503b"/>
  ${brows(38.6, 2, '#4a3527')}${glasses}${eyes}${nose}
  <path d="M39 58q5-6 11-2 6-4 11 2-3 2-6 0-5-2-5 0 0-2-5 0-3 2-6 0z" fill="#6c503b"/>`,
  augustine:
    () => `${body('augustine')}<path d="M34 71c5 8 27 8 32 0l6 2.6c-4 14.5-40 14.5-44 0z" fill="${CREAM}"/><path d="M50 78.2v4.8M48 79.8h4" fill="none" stroke="#8a4145" stroke-width="1.7"/>${neck('augustine')}${ears('augustine')}${head('augustine', 18, 22)}
  <path d="M31 44c-3-12 2-22 9-25 3-3 7-4 10-3 4-2 9-1 12 2 6 3 9 12 7 26-2-6-4-10-6-12-5 2-15 2-22 0-4 3-7 7-10 12z" fill="#2e2621"/>
  <path d="M32 50c0 10 7 17 18 17s18-7 18-17c-3 4-7 6-10 5-5-3-11-3-16 0-3 1-7-1-10-5z" fill="#2e2621"/>
  ${brows(40, 2.1)}${eyes}${nose}${beardMouth('augustine', 58.4)}
  `,
  peter:
    () => `${body('peter', 2)}<path d="M36 70.3c3 3.7 7 5.7 11 6.2-3.5 6.5-8 12.5-13 17.5v31H14V94c.2-13 9-21.3 22-23.7z" fill="#a6845a"/><path d="M36 77c-3 6-7 11.5-12 16.5" fill="none" stroke-width="1.2"/>
  <g transform="rotate(-10 65 85)" fill="none"><g stroke-width="4.8"><circle cx="58.5" cy="85" r="3"/><path d="M61.5 85h12M69.5 85v3M73.5 85v3"/></g><g stroke="#d9a441" stroke-width="2"><circle cx="58.5" cy="85" r="3"/><path d="M61.5 85h12M69.5 85v3M73.5 85v3"/></g></g>${neck('peter')}${ears('peter')}${head('peter', 19.5, 21)}
  ${temples('#ece6dc')}
  <path d="M31 50c-1 14 7 23 19 23s20-9 19-23c-3 4-8 6-11 5-5-2-11-2-16 0-3 1-8-1-11-5z" fill="#ece6dc"/>
  ${brows(39.6, 2.3, '#f4efe6')}${eyes}<path d="M50 47q-3 6 1 7" fill="none"/>
  <path class="fig-mouth" d="M45 59.5q5 3.2 10 0" fill="none"/>`,
  francis:
    () => `${body('francis')}<path d="M29 73c6 9 36 9 42 0l4 9c-10 10-40 10-50 0z" fill="#69492f"/>${neck('francis')}${ears('francis')}${head('francis', 19, 21)}
  <path d="M30.6 48c-3.4-7-2.8-13.4.8-16.4 1-.8 2.3-1.2 3.6-1.1 4.5 2.3 9.6 3.2 15 3.2s10.5-.9 15-3.2c1.3-.1 2.6.3 3.6 1.1 3.6 3 4.2 9.4.8 16.4-.5-5-2-8.8-5-11.2-9 1.9-19.8 1.9-28.8 0-3 2.4-4.5 6.2-5 11.2z" fill="#5b4130"/>
  <path d="M32.5 52c1 9.5 8 15 17.5 15s16.5-5.5 17.5-15c-3 3-6 4.5-9 4-5-2.5-12-2.5-17 0-3 .5-6-1-9-4z" fill="#5b4130"/>
  ${brows(41.6, 1.7)}${eyes}${nose}${beardMouth('francis', 59)}
  <g class="fig-extra"><path d="M75 71c0-5 4-8 8-7 2-1 4 0 4 2l3 1-3 1.5c0 5-4 8-9 7l-7 2z" fill="#8fa9b8"/><circle cx="84" cy="66.5" r=".9" fill="${INK}" stroke="none"/></g>`,
  monica:
    () => `<path d="M31 78V44h38v34z" fill="#d9cbad"/>${body('monica')}<path d="M27.5 75c2.5-2.8 5.3-4.6 8.5-5.2 6 7.2 22 7.2 28 0 3.2.6 6 2.4 8.5 5.2-3.5 8.5-12.5 13.5-22.5 13.5S31 83.5 27.5 75z" fill="#efe4cd"/><path d="M34.5 76.5c8 7 23 7 31 0" fill="none" stroke-width="1.2"/>${neck('monica')}${head('monica', 18, 20.5)}
  <path d="M32 45c0-12 7-19.5 18-19.5S68 33 68 45c-4-8-10-10.5-18-10.5S36 37 32 45z" fill="#4a4340"/>
  <path d="M27 76c-3.5-14-5-28-1.5-39C29 26 38 19.5 50 19.5S71 26 74.5 37c3.5 11 2 25-1.5 39-3-3-6-5-9.5-6 4.5-7 6.7-15.5 5.7-24C68 34.5 60.5 28 50 28s-18 6.5-19.2 18c-1 8.5 1.2 17 5.7 24-3.5 1-6.5 3-9.5 6z" fill="#efe4cd"/>
  ${brows(40.6, 1.8)}${eyes}${nose}${smile(57.5, 4.5)}`,
  perpetua:
    () => `<path d="M31 52c-7-1-9-10-4-14-3-8 3-15 10-14 3-7 14-9 19-3 8-2 15 4 13 12 6 4 5 15-2 18z" fill="#2e2621"/>${body('perpetua')}<path d="M38 70q12 13 24 0l4 1q-16 21-32 0z" fill="#e3b05c"/>${neck('perpetua')}${ears('perpetua')}${head('perpetua', 18, 21)}
  <path d="M31.5 43c.4-12.5 8-20.8 18.5-20.8S68.1 30.5 68.5 43c-3-5-5-7.6-8-8.6-7 2-14 2-21 0-3 1-5 3.6-8 8.6z" fill="#2e2621"/>
  <path d="M33 32.5c10-6 24-6 34 0l.8 4c-11.2-6-24.4-6-35.6 0z" fill="#d9a441"/>
  ${brows(41, 2)}${eyes}${nose}${smile(56.5, 5)}
  ${both('<circle cx="30.5" cy="53.5" r="2" fill="#d9a441" stroke-width="1.2"/>')}`,
  dorothy:
    () => `<path d="M33 44h34v17q-17 5-34 0z" fill="#5f3f2a"/>${body('dorothy')}${neck('dorothy')}${both('<path d="M50 84l-9.5-14-7.5 2.5c.8 7.5 4.5 12.5 11 15z" fill="#fbf5e8"/>')}${head('dorothy', 18.5, 20.5)}
  <path d="M31.5 45c-.5 6 0 11 1.5 16.5-5 .5-7-3-7.5-8-1.5-17 5-32 24.5-32.5 19.5.5 26 15.5 24.5 32.5-.5 5-2.5 8.5-7.5 8 1.5-5.5 2-10.5 1.5-16.5-.5-4-2-7-4.5-9.5-8 1.5-17 .5-24-4-4 3-7 7.5-8.5 13.5z" fill="#7a5238"/>
  ${brows(39.6, 1.7)}${glasses}${eyes}${nose}${smile(57.8, 4.5)}`,
  corrie:
    () => `<circle cx="50" cy="20.8" r="6.4" fill="#d9d2c7"/>${body('corrie')}<path d="M36 71c4 9 24 9 28 0l3 6c-6 11-28 11-34 0z" fill="#75617c"/><circle cx="50" cy="81.5" r="2" fill="#d9a441" stroke-width="1.3"/>${neck('corrie')}${ears('corrie')}${head('corrie', 19, 20.5)}
  <path d="M30 47c-4-15 6-25 20-25s24 10 20 25c-2-8-7-13-12-14-3 2-7 2-9-1-5 4-15 4-19 15z" fill="#d9d2c7"/>
  ${brows(39.7, 1.8, '#9b9284')}${halfMoons}${eyes}${nose}${smile(59.4, 4.8)}`,
  mary: () => `<path d="M32 78V44h36v34z" fill="#874630"/>${body('mary')}<path d="M40 70q10 12 20 0" fill="${SKIN.mary}"/>${neck('mary')}${head('mary', 18, 20.5)}
  ${both('<path d="M50 21.2c-17 .3-25 13-24.5 31 .2 10.5.2 20-1 29.5 5.5 2.2 11 1 14.3-3.5-4.3-9-6.6-18-6.3-31 2-8 8-15 17.5-19z" fill="#a4573a"/>')}
  ${brows(40.4, 1.8, '#6d3826')}${eyes}${nose}${smile(57, 4.5)}`,
};

// What rests on the edge in front of them: both hands, and Augustine's book.
const HANDS = { chesterton: [33, 67], augustine: [35, 65], peter: [38, 62] };
const BOOK =
  '<rect x="39" y="87.5" width="22" height="10" rx="1.6" fill="#4f6f5c"/><path d="M42 90.5h16" fill="none" stroke="#d9b45e" stroke-width="1.3"/>';
const resting = (p) => {
  const [l, r] = HANDS[p] ?? [36, 64];
  return `<g class="fig-hands">${p === 'augustine' ? BOOK : ''}${hand(p, l)}${hand(p, r)}</g>`;
};

const rid = () => 'i' + Math.random().toString(36).slice(2, 9);
// The full bust, sitting at an edge: everything behind it is cut there, however it moves.
// `.fig-all` is what breathes and hops; the hands stay where they are. With `shade`, their own
// outline stands behind them in one flat colour. A photo looks over the edge in a round frame.
export function figureSvg(persona, { className = '', title = '', image = '', shade = false } = {}) {
  const p = PARTS[persona] ? persona : 'lewis';
  const id = image && rid();
  const art = image
    ? `<defs><clipPath id="${id}"><circle cx="50" cy="64" r="33"/></clipPath></defs><image href="${image}" x="17" y="31" width="66" height="66" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="50" cy="64" r="33" fill="none" stroke-width="2.4"/>`
    : PARTS[p]();
  const outline = shade
    ? `<g class="fig-shade" transform="translate(6.2 -2.6)">${image ? '<circle cx="50" cy="64" r="33"/>' : art}</g>`
    : '';
  return `<svg class="figure ${className}" viewBox="0 0 100 100" aria-hidden="${title ? 'false' : 'true'}" role="img">${title ? `<title>${title}</title>` : ''}<g stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><svg class="fig-behind" x="-40" y="-60" width="180" height="${60 + EDGE}" viewBox="0 0 180 ${60 + EDGE}" overflow="hidden"><g transform="translate(40 60)"><g class="fig-all">${outline}<g class="fig-breathe">${art}</g></g></g></svg><path class="fig-edge" d="${image ? `M36 ${EDGE}h28` : `M${p === 'chesterton' ? 12 : p === 'peter' ? 14 : 16} ${EDGE}H${p === 'chesterton' ? 88 : p === 'peter' ? 86 : 84}`}" fill="none"/>${image ? '' : resting(p)}</g></svg>`;
}
// Head and shoulders in a circle, for notes, replies and the people list.
export function avatarSvg(persona, size = 28, image = '') {
  const p = PARTS[persona] ? persona : 'lewis';
  if (image) {
    const id = rid();
    return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 60 60" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="30" cy="30" r="29"/></clipPath></defs><image href="${image}" x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="30" cy="30" r="29" fill="none" stroke="${INK}" stroke-width="2"/></svg>`;
  }
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="17 13.5 66 66" aria-hidden="true"><circle cx="50" cy="46.5" r="33" fill="${PERSONA_COLORS[p]}22"/><g stroke="${INK}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">${PARTS[p]().replace(/<g class="fig-extra">[\s\S]*?<\/g>/g, '')}</g></svg>`;
}
