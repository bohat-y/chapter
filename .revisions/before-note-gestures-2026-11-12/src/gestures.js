// Touch gestures without a library. Each one has a button or menu equivalent in the
// UI, so nothing depends on discovering them; vertical scrolling is never captured.
const vibrate = () => { try { navigator.vibrate?.(8); } catch {} };
// Touches that start at the very edge belong to the system's back gesture.
const EDGE = 24;

// Lifting the finger after a hold can produce a click on whatever just opened under it
// (the menu); drop that one click.
function swallowNextClick() {
 const stop = e => { e.stopPropagation(); e.preventDefault(); };
 document.addEventListener('click', stop, { capture: true, once: true });
 setTimeout(() => document.removeEventListener('click', stop, true), 700);
}

let openTray = null;
export function closeTray() { openTray?.(); openTray = null; }
// Tapping anywhere outside an open tray closes it.
document.addEventListener('pointerdown', e => { if (openTray && !e.target.closest('[data-tray-open]')) closeTray(); }, true);

// A card that can be swiped: right runs onRight (like); left slides the card open over
// an action tray, where every action still needs a tap. Press and hold opens onHold.
// Touch and pen only: a mouse clicks and uses the card's buttons.
export function swipeable(el, { content, onRight, onHold, trayWidth = 0, threshold = 72, ignore = 'input,textarea,select,[data-no-swipe]' }) {
 let start = null, dx = 0, base = 0, mode = null, holdTimer = 0, held = false, swiped = false;
 const settle = x => { content.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)'; content.style.transform = x ? `translateX(${x}px)` : ''; setTimeout(() => { content.style.transition = ''; }, 300); };
 const close = () => { settle(0); el.removeAttribute('data-tray-open'); el.dataset.reveal = ''; base = 0; };
 el.addEventListener('pointerdown', e => {
  // Every new touch starts fresh; only the click that ends a swipe or a hold is swallowed.
  swiped = held = false; mode = null;
  if (e.pointerType === 'mouse' || e.target.closest(ignore) || e.clientX < EDGE || e.clientX > innerWidth - EDGE) return;
  if (openTray && !el.hasAttribute('data-tray-open')) closeTray();
  start = { x: e.clientX, y: e.clientY, id: e.pointerId }; dx = 0; mode = null; held = false;
  holdTimer = setTimeout(() => { if (!mode && !base) { held = true; vibrate(); swallowNextClick(); onHold?.(); start = null; } }, 480);
 });
 el.addEventListener('pointermove', e => {
  if (!start || e.pointerId !== start.id) return;
  const x = e.clientX - start.x, y = e.clientY - start.y;
  // Lock direction after 10px; only a clearly sideways move becomes a swipe.
  if (!mode && Math.hypot(x, y) > 10) { clearTimeout(holdTimer); mode = Math.abs(x) > Math.abs(y) * 2 ? 'swipe' : 'scroll'; if (mode === 'swipe') el.setPointerCapture(e.pointerId); }
  if (mode !== 'swipe') return;
  const raw = base + x, limit = trayWidth || threshold;
  dx = raw > 0 ? (onRight ? Math.min(raw, threshold + (raw - threshold) * .25) : raw * .15) : -Math.min(-raw, limit + (-raw - limit) * .2);
  content.style.transform = `translateX(${dx}px)`;
  const side = dx > 0 ? 'right' : 'left', armed = dx > 0 ? dx >= threshold : -dx >= Math.min(threshold, limit * .5);
  const state = armed ? side : `${side}-pending`;
  if (el.dataset.reveal !== state) { if (armed && side === 'right') vibrate(); el.dataset.reveal = state; }
 });
 const end = e => {
  clearTimeout(holdTimer); if (!start || e.pointerId !== start.id) { start = null; return; }
  if (mode === 'swipe') {
   swiped = true;
   if (dx >= threshold) { onRight?.(); close(); }
   else if (trayWidth && -dx >= Math.min(threshold, trayWidth * .5)) { base = -trayWidth; settle(base); el.dataset.reveal = 'left'; el.setAttribute('data-tray-open', ''); openTray = close; }
   else close();
  }
  start = null;
 };
 el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
 // A swipe, a hold, or a tap on an open card (which closes it) shouldn't also open the note.
 el.addEventListener('click', e => {
  if (swiped || held) { e.stopPropagation(); e.preventDefault(); swiped = held = false; return; }
  if (base && !e.target.closest('[data-tray-action]')) { e.stopPropagation(); e.preventDefault(); close(); }
 }, true);
 el.addEventListener('contextmenu', e => { if (onHold && e.pointerType !== 'touch') { e.preventDefault(); onHold(); } });
}

// Drag a bottom sheet down by its handle or header to close it.
export function dragToDismiss(sheet, handle, onClose) {
 let start = null, dy = 0, t0 = 0;
 handle.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.target.closest('button,input,textarea')) return; start = e.clientY; dy = 0; t0 = performance.now(); handle.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
 handle.addEventListener('pointermove', e => { if (start === null) return; dy = Math.max(0, e.clientY - start); sheet.style.transform = `translateY(${dy}px)`; });
 const end = () => {
  if (start === null) return; start = null; sheet.style.transition = '';
  const fast = dy / Math.max(1, performance.now() - t0) > .6;
  if (dy > 110 || (fast && dy > 30)) onClose(); else sheet.style.transform = '';
 };
 handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

// A horizontal flick (touch) for paging: months in the calendar, notes in the detail view.
export function flick(el, { onNext, onPrev, distance = 60 }) {
 let start = null;
 el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && e.clientX > EDGE && e.clientX < innerWidth - EDGE) start = { x: e.clientX, y: e.clientY }; });
 el.addEventListener('pointerup', e => {
  if (!start) return; const x = e.clientX - start.x, y = e.clientY - start.y; start = null;
  if (Math.abs(x) > distance && Math.abs(x) > Math.abs(y) * 2) (x < 0 ? onNext : onPrev)?.();
 });
 el.addEventListener('pointercancel', () => { start = null; });
}

// Arrange mode: drag a card by its grip to a new place in a vertical list. Calls
// onDrop(from, to) with list indexes; the caller re-renders the list.
export function dragToReorder(list, { item = '.note', grip = '.grip', scroller, onDrop }) {
 let drag = null;
 function move() {
  const d = drag, offset = d.y - d.startY + (scroller.scrollTop - d.startScroll);
  d.el.style.transform = `translateY(${offset}px) scale(1.02)`;
  const center = d.rects[d.from].top + d.rects[d.from].height / 2 + offset;
  let to = d.from;
  d.rects.forEach((r, i) => { const mid = r.top + r.height / 2; if (i < d.from && center < mid) to = Math.min(to, i); if (i > d.from && center > mid) to = Math.max(to, i); });
  d.to = to;
  d.items.forEach((el, i) => { if (i === d.from) return; const shift = i > d.from && i <= to ? -d.size : i < d.from && i >= to ? d.size : 0; el.style.transform = shift ? `translateY(${shift}px)` : ''; });
 }
 // Near the top or bottom of the scroller, keep scrolling while the card is held there.
 const autoScroll = () => {
  if (!drag) return; const r = scroller.getBoundingClientRect(), edge = 60, y = drag.y;
  const speed = y < r.top + edge ? -(r.top + edge - y) / 4 : y > r.bottom - edge ? (y - (r.bottom - edge)) / 4 : 0;
  if (speed) { scroller.scrollTop += speed; move(); }
  drag.raf = requestAnimationFrame(autoScroll);
 };
 list.addEventListener('pointerdown', e => {
  const handle = e.target.closest(grip); if (!handle) return;
  e.preventDefault();
  const items = [...list.querySelectorAll(item)], el = handle.closest(item), from = items.indexOf(el);
  const gap = items[1] ? items[1].getBoundingClientRect().top - items[0].getBoundingClientRect().bottom : 10;
  drag = { el, items, from, to: from, startY: e.clientY, y: e.clientY, startScroll: scroller.scrollTop, rects: items.map(i => i.getBoundingClientRect()), size: el.getBoundingClientRect().height + gap };
  items.forEach(i => { if (i !== el) i.style.transition = 'transform .2s'; });
  el.classList.add('dragging'); handle.setPointerCapture(e.pointerId); vibrate(); drag.raf = requestAnimationFrame(autoScroll);
 });
 list.addEventListener('pointermove', e => { if (!drag) return; drag.y = e.clientY; move(); });
 const end = () => { if (!drag) return; const { from, to, items, raf } = drag; cancelAnimationFrame(raf); drag = null; items.forEach(i => { i.style.transform = ''; i.style.transition = ''; i.classList.remove('dragging'); }); if (from !== to) onDrop(from, to); };
 list.addEventListener('pointerup', end); list.addEventListener('pointercancel', end);
}
