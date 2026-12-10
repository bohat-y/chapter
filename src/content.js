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
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Older notes kept a passage in a separate field; read it as part of the text.
export const textOf = (n) =>
  n.kind === 'reference' && n.reference ? `${n.reference}${n.body ? ' — ' + n.body : ''}` : n.body;
// Note text with Bible references marked up; the passages themselves are shown separately.
export function richText(text) {
  const refs = findReferences(text);
  let out = '',
    i = 0;
  for (const r of refs) {
    out +=
      esc(text.slice(i, r.index)) +
      `<button type="button" class="verse-ref" data-action="open-verse" data-ref="${refKey(r)}">${esc(r.text)}</button>`;
    i = r.index + r.length;
  }
  return out + esc(text.slice(i));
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
