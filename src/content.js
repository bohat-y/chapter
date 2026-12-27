import { findReferences, passage, refKey, parseKey, label, versionName, preferredVersion } from './bible.js';

export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export const trunc = (s, n) => {
  s = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Older notes kept a passage in a separate field; read it as part of the text.
export const textOf = (n) =>
  n.kind === 'reference' && n.reference ? `${n.reference}${n.body ? ' — ' + n.body : ''}` : n.body;

const isRange = ({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > start;

// Text as HTML, with its Bible references and somebody's highlights marked up. A highlight that
// touches a reference colours all of it, so that it stays one thing to tap.
function markUp(text, highlights, { reference, highlight }) {
  const ranges = (highlights ?? []).filter(isRange);
  const references = new Map(findReferences(text).map((r) => [r.index, r]));
  const colorAt = (i) => ranges.find((h) => i >= h.start && i < h.end)?.color ?? null;
  let out = '';
  let open = null;
  const paint = (color) => {
    if (color === open) return;
    if (open) out += '</mark>';
    if (color) out += `<mark class="${highlight(color)}">`;
    open = color;
  };
  for (let at = 0, end; at < text.length; at = end) {
    const found = references.get(at);
    let color = colorAt(at);
    if (found) {
      end = at + found.length;
      for (let i = at; i < end && !color; i++) color = colorAt(i);
    } else {
      end = at + 1;
      while (end < text.length && !references.has(end) && colorAt(end) === color) end++;
    }
    paint(color);
    out += found ? reference(found) : esc(text.slice(at, end));
  }
  paint(null);
  return out;
}

const asButton = (r) =>
  `<button type="button" class="verse-ref" data-action="open-verse" data-ref="${refKey(r)}">${esc(r.text)}</button>`;

// What people read. The passages themselves are shown separately.
export const richText = (text, highlights) =>
  markUp(String(text ?? ''), highlights, { reference: asButton, highlight: (color) => `nhl nhl-${color}` });

// What lies under the field while somebody writes. It has to be exactly as wide as the text in the
// field, so nothing in here may change the width of a letter.
export function richTextOverlay(text, highlights) {
  text = String(text ?? '');
  const html = markUp(text, highlights, {
    reference: (r) => `<span class="rt-ref">${esc(r.text)}</span>`,
    highlight: (color) => `rt-hl rt-${color}`,
  });
  return text.endsWith('\n') ? html + '\u200b' : html; // the empty last line that a field shows
}

export function versesHtml(text, { max = 3, compact = true } = {}) {
  const seen = new Set(),
    refs = findReferences(text)
      .filter((r) => {
        const k = refKey(r);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, max);
  return refs
    .map(
      (r) =>
        `<figure class="verse ${compact ? 'compact' : ''}" data-ref="${refKey(r)}"><blockquote class="verse-text">…</blockquote><figcaption>${esc(label(r))}<button type="button" class="version-tag" data-action="open-verse" data-ref="${refKey(r)}" aria-label="Read ${esc(label(r))} in another version">${versionName(r.version || preferredVersion())}</button></figcaption></figure>`,
    )
    .join('');
}

// Passages load from the bundled translations after render; cards show the first few verses.
export function hydrateVerses(root = document, version) {
  const jobs = [];
  for (const el of $$('.verse[data-ref]:not([data-loaded])', root)) {
    el.dataset.loaded = '1';
    const compact = el.classList.contains('compact'),
      r = parseKey(el.dataset.ref);
    jobs.push(
      passage(r, version || undefined)
        .then((vs) => {
          const shown = compact ? vs.slice(0, 4) : vs,
            multi = vs.length > 1,
            chapters = new Set(vs.map((v) => v.chapter)).size > 1;
          $('.verse-text', el).innerHTML =
            shown
              .map(
                (v) =>
                  `${multi ? `<sup>${chapters && v.verse === 1 ? v.chapter + ':' : ''}${v.verse}</sup>` : ''}${esc(v.text)}`,
              )
              .join(' ') +
            (compact && vs.length > shown.length
              ? `<span class="verse-more"> … ${vs.length - shown.length} more</span>`
              : '');
        })
        .catch(() => {
          $('.verse-text', el).textContent = 'This passage couldn’t be loaded.';
        }),
    );
  }
  return Promise.all(jobs);
}
