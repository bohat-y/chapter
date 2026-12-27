// Note dragging. The card stays
// in the DOM as a placeholder and a clone is lifted to <body>; the pointer is
// captured on the LIST (which never unmounts), so the touch stream survives —
// that's what makes the drag smooth and work on a phone. Reorder is a masonry
// re-layout with FLIP animation.
import { layoutCards } from './layout.js';

const vibrate = () => {
  try {
    navigator.vibrate?.(8);
  } catch {}
};
const EDGE = 24;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function swallowNextClick() {
  const clear = () => {
    document.removeEventListener('click', stop, true);
    document.removeEventListener('pointerdown', clear, true);
  };
  const stop = (e) => {
    e.stopPropagation();
    e.preventDefault();
    clear();
  };
  document.addEventListener('click', stop, { capture: true, once: true });
  document.addEventListener('pointerdown', clear, { capture: true, once: true });
  setTimeout(clear, 700);
}

// `opts` is a live object the caller mutates; every callback reads it fresh.
export function noteDrag(list, opts) {
  let active = null,
    finishing = false;
  const scroller = () => opts.scroller?.() || list.parentElement;
  const notesById = () => opts.notesById?.() || new Map();
  const layout = (cards, placement) => layoutCards(list, cards, placement, notesById());
  const relayout = () => {
    if (!active) layout([...list.querySelectorAll('.note')], null);
  };
  const cards = () => [...list.querySelectorAll('.note')];

  const restingRect = (el) => {
    const r = el.getBoundingClientRect(),
      t = getComputedStyle(el).transform;
    const m = t === 'none' ? { m41: 0, m42: 0 } : new DOMMatrixReadOnly(t);
    return {
      left: r.left - m.m41,
      right: r.right - m.m41,
      top: r.top - m.m42,
      bottom: r.bottom - m.m42,
      height: r.height,
    };
  };

  function preview(d) {
    const bounds = scroller().getBoundingClientRect();
    if (d.x < bounds.left || d.x > bounds.right || d.y < bounds.top || d.y > bounds.bottom) return;
    const box = list.getBoundingClientRect();
    const column = Math.max(0, Math.min(d.count - 1, Math.floor(((d.x - box.left) / box.width) * d.count)));
    const slot = restingRect(d.el);
    if (column === d.columns.get(d.el) && d.y >= slot.top && d.y <= slot.bottom) return;
    const others = d.preview.filter((el) => el !== d.el);
    const destination = others.filter((el) => d.columns.get(el) === column);
    const next = destination.find((el) => {
      const r = restingRect(el);
      return d.y < r.top + r.height / 2;
    });
    const at = next
      ? others.indexOf(next)
      : destination.length
        ? others.indexOf(destination.at(-1)) + 1
        : others.length;
    if (at === d.preview.indexOf(d.el) && column === d.columns.get(d.el)) return;
    const rects = new Map(d.preview.map((el) => [el, el.getBoundingClientRect()]));
    d.preview.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    d.columns.set(d.el, column);
    others.splice(at, 0, d.el);
    d.preview = others;
    layout(others, d.columns);
    if (!reducedMotion())
      for (const el of others) {
        if (el === d.el) continue;
        const before = rects.get(el),
          after = el.getBoundingClientRect();
        el.animate(
          [
            { transform: `translate(${before.left - after.left}px,${before.top - after.top}px)` },
            { transform: 'none' },
          ],
          { duration: 160, easing: 'ease-out' },
        );
      }
  }
  const moveOverlay = (d) => {
    d.overlay.style.left = `${d.x - d.offsetX}px`;
    d.overlay.style.top = `${d.y - d.offsetY}px`;
  };

  function frame() {
    const d = active;
    if (!d || d.mode !== 'drag') return;
    const r = scroller().getBoundingClientRect(),
      edge = 56;
    const speed =
      d.y < r.top + edge
        ? -Math.min(14, (r.top + edge - d.y) / 4)
        : d.y > r.bottom - edge
          ? Math.min(14, (d.y - r.bottom + edge) / 4)
          : 0;
    if (speed && d.x >= r.left && d.x <= r.right) {
      scroller().scrollBy({ top: speed, behavior: 'instant' });
      preview(d);
    }
    d.raf = requestAnimationFrame(frame);
  }

  function lift(d) {
    if (active !== d || d.mode || !opts.canMove()) return;
    clearTimeout(d.timer);
    d.mode = 'drag';
    d.items = cards();
    d.preview = [...d.items];
    d.count = +list.dataset.columns || 1;
    d.columns = new Map(d.items.map((el) => [el, +(el.dataset.column || 0)]));
    d.originalColumns = new Map(d.columns);
    d.items.forEach((el) => {
      el.classList.remove('fresh');
      el.getAnimations().forEach((a) => a.cancel());
    });
    const r = d.el.getBoundingClientRect();
    d.offsetX = d.x - r.left;
    d.offsetY = d.y - r.top;
    d.overlay = d.el.cloneNode(true);
    d.overlay.className = 'note note-lift';
    d.overlay.removeAttribute('data-note');
    d.overlay.removeAttribute('tabindex');
    d.overlay.setAttribute('aria-hidden', 'true');
    d.overlay.inert = true;
    d.overlay.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    Object.assign(d.overlay.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
    document.body.append(d.overlay);
    d.el.classList.add('note-placeholder');
    d.hint = document.createElement('div');
    d.hint.className = 'pickup-hint';
    d.hint.textContent = d.pointerType === 'mouse' ? 'Drop to place · Esc to cancel' : 'Release to place';
    document.body.append(d.hint);
    document.body.classList.add('holding-note');
    try {
      list.setPointerCapture(d.id);
    } catch {}
    vibrate();
    d.raf = requestAnimationFrame(frame);
  }

  const onDown = (e) => {
    if (finishing || active || !opts.canInteract() || !e.isPrimary || e.button !== 0) return;
    const el = e.target.closest('.note');
    if (!el || e.target.closest('button,a,input,textarea,select,[data-no-swipe]')) return;
    if (e.pointerType !== 'mouse' && (e.clientX < EDGE || e.clientX > innerWidth - EDGE)) return;
    const d = (active = {
      el,
      id: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      mode: null,
    });
    opts.onBusy?.(true);
    if (e.pointerType !== 'mouse')
      d.timer = setTimeout(() => {
        if (opts.canMove()) lift(d);
        else {
          swallowNextClick();
          finish(true);
          opts.onMenu?.(el.dataset.note);
        }
      }, 380);
  };
  const onMove = (e) => {
    const d = active;
    if (!d || d.id !== e.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const x = d.x - d.startX,
      y = d.y - d.startY;
    if (!d.mode && Math.hypot(x, y) > 8) {
      clearTimeout(d.timer);
      if (d.pointerType === 'mouse') {
        if (opts.canMove()) lift(d);
        else d.mode = 'scroll';
      } else d.mode = 'scroll'; // touch: a move before the hold scrolls the feed
    }
    if (d.mode === 'drag') {
      e.preventDefault();
      moveOverlay(d);
      preview(d);
    }
  };
  const onTouchMove = (e) => {
    if (e.cancelable && active?.mode === 'drag') e.preventDefault();
  };

  async function finish(cancel = false) {
    const d = active;
    if (!d) return;
    active = null;
    finishing = true;
    clearTimeout(d.timer);
    cancelAnimationFrame(d.raf);
    try {
      if (list.hasPointerCapture(d.id)) list.releasePointerCapture(d.id);
    } catch {}
    const used = d.mode === 'drag';
    if (used) swallowNextClick();
    try {
      if (d.mode === 'drag') {
        const r = d.el.getBoundingClientRect(),
          bounds = scroller().getBoundingClientRect();
        cancel = cancel || d.x < bounds.left || d.x > bounds.right || d.y < bounds.top || d.y > bounds.bottom;
        if (!cancel && !reducedMotion())
          await d.overlay.animate(
            [
              { left: d.overlay.style.left, top: d.overlay.style.top, transform: 'scale(1.025) rotate(-1deg)' },
              { left: `${r.left}px`, top: `${r.top}px`, transform: 'scale(1) rotate(0deg)' },
            ],
            { duration: 140, easing: 'ease-out', fill: 'forwards' },
          ).finished;
        d.overlay.remove();
        d.hint.remove();
        d.el.classList.remove('note-placeholder');
        document.body.classList.remove('holding-note');
        const from = d.items.indexOf(d.el),
          to = d.preview.indexOf(d.el);
        if (cancel) {
          d.items.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
          layout(d.items, d.originalColumns);
        } else if (from !== to || d.columns.get(d.el) !== d.originalColumns.get(d.el)) {
          const column = d.columns.get(d.el),
            next = d.preview.slice(to + 1).find((el) => d.columns.get(el) === column);
          const placement =
            d.count > 1
              ? {
                  column: column / (d.count - 1),
                  columnCount: d.count,
                  placements: d.items.map((el) => ({
                    id: el.dataset.note,
                    column: d.originalColumns.get(el) / (d.count - 1),
                  })),
                }
              : {};
          opts.onUsed?.();
          await opts.onDrop(d.el.dataset.note, next?.dataset.note ?? null, placement);
        }
      }
    } catch (error) {
      if (d.items) {
        d.items.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
        layout(d.items, d.originalColumns);
      }
      opts.onError?.(error.message);
    } finally {
      d.overlay?.remove();
      d.hint?.remove();
      d.el.classList.remove('note-placeholder');
      document.body.classList.remove('holding-note');
      if (!used) await new Promise((r) => setTimeout(r, 0));
      finishing = false;
      opts.onBusy?.(false);
    }
  }

  const onUp = (e) => {
    if (active?.id === e.pointerId) finish();
  };
  const onCancel = (e) => {
    if (active?.id === e.pointerId) finish(true);
  };
  const onLost = (e) => {
    if (e.target === list && active?.id === e.pointerId) finish(true);
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && active) {
      e.preventDefault();
      e.stopImmediatePropagation();
      finish(true);
    }
  };
  const onBlur = () => finish(true);
  const onVis = () => {
    if (document.hidden) finish(true);
  };

  list.addEventListener('pointerdown', onDown);
  list.addEventListener('pointermove', onMove);
  list.addEventListener('touchmove', onTouchMove, { passive: false });
  list.addEventListener('dragstart', (e) => e.preventDefault());
  list.addEventListener('pointerup', onUp);
  list.addEventListener('pointercancel', onCancel);
  list.addEventListener('lostpointercapture', onLost);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVis);

  return {
    relayout,
    destroy() {
      if (active) finish(true);
      list.removeEventListener('pointerdown', onDown);
      list.removeEventListener('pointermove', onMove);
      list.removeEventListener('touchmove', onTouchMove);
      list.removeEventListener('pointerup', onUp);
      list.removeEventListener('pointercancel', onCancel);
      list.removeEventListener('lostpointercapture', onLost);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
