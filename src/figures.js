// The companions: flat ink-and-wash portraits drawn in SVG, in the same line weight
// as the icons, so they read as part of the notebook rather than a separate scene.
// One drawing serves three sizes: peeking over the paper's edge, as a note's avatar,
// and as a choice in the welcome and profile sheets.
export const PERSONA_COLORS = { lewis: '#8d6a45', chesterton: '#8a4145', augustine: '#b08a3c', peter: '#56708a' };
export const PERSONA_NAMES = { lewis: 'C. S. Lewis', chesterton: 'G. K. Chesterton', augustine: 'Augustine', peter: 'Peter' };
const INK = '#2f2a26';
const SKIN = { lewis: '#eec5a3', chesterton: '#f0c9a6', augustine: '#bf8b62', peter: '#e0ab86' };

// Shared bust: shoulders cut flat at y=94 (the paper's edge), a head on a short neck.
const body = (p, wide = 0) => `<path class="fig-body" d="M${16 - wide} 94c0-14 9-22 22-24h24c13 2 22 10 22 24z" fill="${PERSONA_COLORS[p]}"/>`;
const neck = p => `<path d="M44 62v9q6 4 12 0v-9" fill="${SKIN[p]}"/>`;
const ears = p => `<ellipse cx="31" cy="46" rx="3.6" ry="5" fill="${SKIN[p]}"/><ellipse cx="69" cy="46" rx="3.6" ry="5" fill="${SKIN[p]}"/>`;
const head = (p, rx = 19, ry = 21) => `<ellipse cx="50" cy="44" rx="${rx}" ry="${ry}" fill="${SKIN[p]}"/>`;
const eyes = `<g class="fig-eyes"><circle cx="43" cy="46" r="2.1" fill="${INK}" stroke="none"/><circle cx="57" cy="46" r="2.1" fill="${INK}" stroke="none"/></g>`;
const nose = '<path d="M50 47q-2.4 5 0.6 6" fill="none"/>';
const smile = (y = 57, w = 4.5) => `<path class="fig-mouth" d="M${50 - w} ${y}q${w} 3 ${w * 2} 0" fill="none"/>`;
const hands = (p, l = 36, r = 64) => `<g class="fig-hands"><path d="M${l - 7} 99q0-6 7-6t7 6z" fill="${SKIN[p]}"/><path d="M${r - 7} 99q0-6 7-6t7 6z" fill="${SKIN[p]}"/></g>`;

const PARTS = {
 lewis: () => `${body('lewis')}<path d="M40 70l10 16 10-16" fill="#f3ead8"/><path d="M48 72h4l-1 13h-2z" fill="#7d3b34"/><path d="M38 70l8 15M62 70l-8 15" fill="none"/>${neck('lewis')}${ears('lewis')}${head('lewis', 19.5, 20.5)}
  <path d="M30.5 47c-1-9 1-14 4-17-4 6-2 13 0 19zM69.5 47c1-9-1-14-4-17 4 6 2 13 0 19z" fill="#4c3b2e"/>
  <path d="M38 40q5-2.5 9-.5M53 39.5q4-2 9 .5" fill="none" stroke-width="2.2"/>${eyes}${nose}${smile(57, 5)}
  <g class="fig-pipe"><path d="M58 57.5h7l1.5-3h4.5v4q-1 3-4 3h-2" fill="#4a3224"/></g>${hands('lewis')}`,
 chesterton: () => `${body('chesterton', 4)}<path d="M20 86c4-10 14-15 30-15s26 5 30 15" fill="#6c3035"/><path d="M45 74l5 3 5-3-5 4z" fill="${INK}"/>${neck('chesterton')}${ears('chesterton')}${head('chesterton', 21, 22)}
  <path d="M28 44c-3-17 9-27 24-26 13 0 22 9 20 24-3-7-6-11-11-12-4 5-14 6-21 3-5 2-9 6-12 11z" fill="#6c503b"/>
  <circle cx="43" cy="46" r="5" fill="#fff8" /><circle cx="57" cy="46" r="5" fill="#fff8"/><path d="M48 46h4" fill="none"/>${eyes}
  <path d="M37.5 39.5q4.5-2 9 0M53.5 39.5q4.5-2 9 0" fill="none" stroke-width="2.4"/>${nose}
  <path d="M39 57q5-6 11-2 6-4 11 2-3 2-6 0-5-2-5 0 0-2-5 0-3 2-6 0z" fill="#6c503b"/>${hands('chesterton', 33, 67)}`,
 augustine: () => `${body('augustine')}<path d="M27 78q23 12 46 0v6q-23 12-46 0z" fill="#f3ead8"/><path d="M50 81v10M47 85h6" fill="none" stroke="#7d3b34" stroke-width="2"/>${neck('augustine')}${ears('augustine')}${head('augustine', 18, 22)}
  <path d="M31 44c-3-12 2-22 9-25 3-3 7-4 10-3 4-2 9-1 12 2 6 3 9 12 7 26-2-6-4-10-6-12-5 2-15 2-22 0-4 3-7 7-10 12z" fill="#2e2621"/>
  <path d="M32 50c0 10 7 17 18 17s18-7 18-17c-3 4-7 6-10 5-5-3-11-3-16 0-3 1-7-1-10-5z" fill="#2e2621"/>
  <path d="M38 40q5-2 9 0M53 40q5-2 9 0" fill="none" stroke-width="2.4"/>${eyes}${nose}<path class="fig-mouth" d="M46 58q4 2.5 8 0" fill="none" stroke="#6b3a2c"/>
  <rect x="40" y="88" width="20" height="9" rx="1.5" fill="#7a4b33"/><path d="M50 88v9" fill="none"/>${hands('augustine', 35, 65)}`,
 peter: () => `${body('peter', 2)}<path d="M18 92c2-12 10-19 22-21l-8 20z" fill="#a6845a"/>${neck('peter')}${ears('peter')}${head('peter', 19.5, 21)}
  <path d="M30.5 49c-2-9 0-15 4-18-3 7-1 13 1 19zM69.5 49c2-9 0-15-4-18 3 7 1 13-1 19z" fill="#e7e1d6"/>
  <path d="M31 50c-1 14 7 23 19 23s20-9 19-23c-3 4-8 6-11 5-5-2-11-2-16 0-3 1-8-1-11-5z" fill="#ece6dc"/>
  <path d="M37.5 39.5q5-3 9-.5M53.5 39q4-2.5 9 .5" fill="none" stroke-width="3" stroke="#d8d1c4"/>${eyes}<path d="M50 46q-3 6 1 7.5" fill="${SKIN.peter}"/>
  <path class="fig-mouth" d="M45 59q5 3 10 0" fill="none"/><path d="M58 89l12-2M68 85l2 2-2 3" fill="none" stroke="#b38a2e" stroke-width="2.4"/><circle cx="56" cy="89.5" r="3" fill="none" stroke="#b38a2e" stroke-width="2.2"/>${hands('peter', 38, 62)}`,
};

const rid = () => 'i' + Math.random().toString(36).slice(2, 9);
// The full bust. Breathing, blinking and nods are CSS animations on the classed groups.
// With an uploaded photo, a round framed portrait peeks over the bench instead.
export function figureSvg(persona, { className = '', title = '', image = '' } = {}) {
 const p = PARTS[persona] ? persona : 'lewis';
 if (image) {
  const id = rid();
  return `<svg class="figure ${className}" viewBox="0 0 100 100" aria-hidden="${title ? 'false' : 'true'}" role="img">${title ? `<title>${title}</title>` : ''}<g class="fig-breathe"><defs><clipPath id="${id}"><circle cx="50" cy="48" r="31"/></clipPath></defs><image href="${image}" x="19" y="17" width="62" height="62" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="50" cy="48" r="31" fill="none" stroke="${INK}" stroke-width="2.4"/></g></svg>`;
 }
 return `<svg class="figure ${className}" viewBox="0 0 100 100" aria-hidden="${title ? 'false' : 'true'}" role="img">${title ? `<title>${title}</title>` : ''}<g class="fig-all" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><g class="fig-breathe">${PARTS[p]()}</g></g></svg>`;
}
// Head and shoulders in a circle, for notes, replies and the people list.
export function avatarSvg(persona, size = 28, image = '') {
 const p = PARTS[persona] ? persona : 'lewis';
 if (image) {
  const id = rid();
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 60 60" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="30" cy="30" r="29"/></clipPath></defs><image href="${image}" x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="30" cy="30" r="29" fill="none" stroke="${INK}" stroke-width="2"/></svg>`;
 }
 return `<svg class="avatar" width="${size}" height="${size}" viewBox="20 16 60 60" aria-hidden="true"><circle cx="50" cy="46" r="30" fill="${PERSONA_COLORS[p]}22"/><g stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${PARTS[p]().replace(/<g class="fig-(hands|pipe)">[\s\S]*?<\/g>/g, '')}</g></svg>`;
}
