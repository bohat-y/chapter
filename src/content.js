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
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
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
// Note text with verse references AND a reader's colour highlights marked up.
// References stay a single clickable unit; a highlight that touches a reference
// tints the whole reference rather than splitting the button.
export function richTextMarked(text, highlights = []) {
  text = String(text ?? '');
  const hls = (highlights || []).filter((h) => Number.isFinite(h.start) && Number.isFinite(h.end) && h.end > h.start);
  if (!hls.length) return richText(text);
  const refs = findReferences(text);
  const refAt = (i) => refs.find((r) => r.index === i);
  const colorAt = (i) => {
    for (const h of hls) if (i >= h.start && i < h.end) return h.color;
    return null;
  };
  const refStarts = new Set(refs.map((r) => r.index));
  let out = '',
    pos = 0,
    open = null;
  const mark = (c) => {
    if (open !== c) {
      if (open) out += '</mark>';
      if (c) out += `<mark class="nhl nhl-${c}">`;
      open = c;
    }
  };
  while (pos < text.length) {
    const r = refAt(pos);
    if (r) {
      let c = null;
      for (let k = r.index; k < r.index + r.length; k++) {
        const cc = colorAt(k);
        if (cc) {
          c = cc;
          break;
        }
      }
      mark(c);
      out += `<button type="button" class="verse-ref" data-action="open-verse" data-ref="${refKey(r)}">${esc(r.text)}</button>`;
      pos = r.index + r.length;
    } else {
      const c = colorAt(pos);
      mark(c);
      let end = pos + 1;
      while (end < text.length && colorAt(end) === c && !refStarts.has(end)) end++;
      out += esc(text.slice(pos, end));
      pos = end;
    }
  }
  mark(null);
  return out;
}
// A render for the live editor backdrop that sits behind a transparent textarea:
// it must reproduce the text EXACTLY (same characters, same wrapping) so the two
// stay pixel-aligned, so highlights are background-only and verse mentions are
// styled with colour/underline — never anything that changes a glyph's width.
export function richTextOverlay(text, highlights = []) {
  text = String(text ?? '');
  const hls = (highlights || []).filter((h) => Number.isFinite(h.start) && Number.isFinite(h.end) && h.end > h.start);
  const refs = findReferences(text);
  const refAt = (i) => refs.find((r) => r.index === i);
  const refStarts = new Set(refs.map((r) => r.index));
  const colorAt = (i) => {
    for (const h of hls) if (i >= h.start && i < h.end) return h.color;
    return null;
  };
  let out = '',
    pos = 0,
    open = null;
  const mark = (c) => {
    if (open !== c) {
      if (open) out += '</mark>';
      if (c) out += `<mark class="rt-hl rt-${c}">`;
      open = c;
    }
  };
  while (pos < text.length) {
    const r = refAt(pos);
    if (r) {
      let c = null;
      for (let k = r.index; k < r.index + r.length; k++) {
        const cc = colorAt(k);
        if (cc) {
          c = cc;
          break;
        }
      }
      mark(c);
      out += `<span class="rt-ref">${esc(r.text)}</span>`;
      pos = r.index + r.length;
    } else {
      const c = colorAt(pos);
      mark(c);
      let end = pos + 1;
      while (end < text.length && colorAt(end) === c && !refStarts.has(end)) end++;
      out += esc(text.slice(pos, end));
      pos = end;
    }
  }
  mark(null);
  if (text.endsWith('\n')) out += '​'; // mirror the blank line a textarea keeps
  return out;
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
