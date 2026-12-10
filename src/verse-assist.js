import { suggestBooks } from './bible.js';
import { icon } from './icons.js';
import { esc, versesHtml, hydrateVerses } from './content.js';

// Typing help for verses: book-name suggestions and a live preview of quoted passages.
export function verseAssist(textarea, preview, suggest) {
  let timer,
    frag = '';
  const listeners = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: listeners.signal });
  const update = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // The book being typed may be one word ("joh"), or more ("1 co", "song of").
      const before = textarea.value.slice(0, textarea.selectionStart),
        words = before.split(/\s+/);
      let books = [];
      frag = '';
      if (!/\s$/.test(before))
        for (let k = Math.min(3, words.length); k >= 1; k--) {
          const cand = words.slice(-k).join(' ');
          if (!/^([1-3]\s?)?[A-Za-z][A-Za-z ]*$/.test(cand)) continue;
          const found = suggestBooks(cand).filter((b) => b.toLowerCase() !== cand.toLowerCase());
          if (found.length) {
            books = found;
            frag = cand;
            break;
          }
        }
      suggest.innerHTML = books
        .map(
          (b) => `<button type="button" class="chip" data-book="${esc(b)}">${icon('book')}${esc(b)}</button>`,
        )
        .join('');
      const html = versesHtml(textarea.value, { max: 3 });
      if (preview.dataset.html !== html) {
        preview.dataset.html = html;
        preview.innerHTML = html;
        hydrateVerses(preview);
      }
    }, 120);
  };
  listen(suggest, 'pointerdown', (e) => e.preventDefault());
  listen(suggest, 'click', (e) => {
    const b = e.target.closest('[data-book]');
    if (!b) return;
    const pos = textarea.selectionStart;
    textarea.setRangeText(`${b.dataset.book} `, pos - frag.length, pos, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
    update();
  });
  listen(textarea, 'input', update);
  listen(textarea, 'click', update);
  update();
  return () => {
    clearTimeout(timer);
    listeners.abort();
  };
}
