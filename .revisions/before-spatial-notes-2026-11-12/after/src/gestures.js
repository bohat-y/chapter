// Notes have one interaction surface: tap to read, hold/drag to move, swipe for actions.
const vibrate = () => { try { navigator.vibrate?.(8); } catch {} };
const EDGE = 24;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function swallowNextClick() {
 const clear = () => { document.removeEventListener('click', stop, true); document.removeEventListener('pointerdown', clear, true); };
 const stop = e => { e.stopPropagation(); e.preventDefault(); clear(); };
 document.addEventListener('click', stop, { capture: true, once: true });
 // A new deliberate tap (for example Delete in the revealed tray) is not the
 // synthetic click from the gesture that just ended.
 document.addEventListener('pointerdown', clear, { capture: true, once: true });
 setTimeout(clear, 700);
}
let openTray = null;
export function closeTray() { openTray?.(); openTray = null; }
document.addEventListener('pointerdown', e => { if (openTray && !e.target.closest('[data-tray-open]')) closeTray(); }, true);

export function noteGestures(list, { scroller, canMove, canInteract, layout, onDrop, onLike, onMenu, onBusy, onUsed, onError }) {
 let active = null, finishing = false;
 const cards = () => [...list.querySelectorAll('.note')].sort((a,b) => +a.dataset.position - +b.dataset.position);
 const closeCard = el => {
  if(el.querySelector('.swipe-under').contains(document.activeElement))el.focus({preventScroll:true});
  el.querySelector('.note-card').style.transform = '';
  el.removeAttribute('data-tray-open'); el.removeAttribute('data-reveal');
  el.querySelector('.swipe-under').setAttribute('aria-hidden', 'true');
  el.querySelectorAll('[data-tray-action]').forEach(b => b.tabIndex = -1);
 };
 // Ignore FLIP animation offsets when finding the intended slot.
 const restingRect = el => {const r=el.getBoundingClientRect(),transform=getComputedStyle(el).transform;
  const m=transform==='none'?{m41:0,m42:0}:new DOMMatrixReadOnly(transform);
  return {left:r.left-m.m41,right:r.right-m.m41,top:r.top-m.m42,bottom:r.bottom-m.m42,height:r.height};};
 function preview(d) {
  const bounds = scroller.getBoundingClientRect();
  if (d.x < bounds.left || d.x > bounds.right || d.y < bounds.top || d.y > bounds.bottom) return;
  const box=list.getBoundingClientRect(),column=Math.max(0,Math.min(d.count-1,Math.floor((d.x-box.left)/box.width*d.count)));
  const slot=restingRect(d.el);
  if (column===d.columns.get(d.el)&&d.y>=slot.top&&d.y<=slot.bottom) return;
  const others=d.preview.filter(el=>el!==d.el),destination=others.filter(el=>d.columns.get(el)===column);
  // Choose a vertical slot only inside the column under the pointer, including
  // an empty column or the open space below its last card.
  const next=destination.find(el=>{const r=restingRect(el);return d.y<r.top+r.height/2;});
  const at=next?others.indexOf(next):destination.length?others.indexOf(destination.at(-1))+1:others.length;
  if (at===d.preview.indexOf(d.el)&&column===d.columns.get(d.el)) return;
  const rects=new Map(d.preview.map(el=>[el,el.getBoundingClientRect()]));
  d.preview.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
  d.columns.set(d.el,column);others.splice(at,0,d.el);d.preview=others;layout(others,d.columns);
  if (!reducedMotion()) for (const el of others) {
   if (el === d.el) continue;
   const before=rects.get(el),after=el.getBoundingClientRect();
   el.animate([{transform:`translate(${before.left-after.left}px,${before.top-after.top}px)`},{transform:'none'}],{duration:160,easing:'ease-out'});
  }
 }
 function moveOverlay(d) {
  d.overlay.style.left = `${d.x-d.offsetX}px`; d.overlay.style.top = `${d.y-d.offsetY}px`;
 }
 function frame() {
  const d = active; if (!d || d.mode !== 'drag') return;
  const r = scroller.getBoundingClientRect(), edge = 56;
  const speed = d.y < r.top+edge ? -Math.min(14,(r.top+edge-d.y)/4) : d.y > r.bottom-edge ? Math.min(14,(d.y-r.bottom+edge)/4) : 0;
  if (speed && d.x >= r.left && d.x <= r.right) { scroller.scrollBy({top:speed,behavior:'instant'}); preview(d); }
  d.raf = requestAnimationFrame(frame);
 }
 function lift(d) {
  if (active !== d || d.mode || !canMove()) return;
  clearTimeout(d.timer); closeTray(); d.mode = 'drag';
  d.items = cards(); d.preview = [...d.items];d.count=+list.dataset.columns||1;
  d.columns=new Map(d.items.map(el=>[el,+(el.dataset.column||0)]));d.originalColumns=new Map(d.columns);
  d.items.forEach(el => { el.classList.remove('fresh'); el.getAnimations().forEach(a=>a.cancel()); });
  const r = d.el.getBoundingClientRect();
  d.offsetX = d.x-r.left; d.offsetY = d.y-r.top;
  d.overlay = d.el.cloneNode(true); d.overlay.className = 'note note-lift';
  d.overlay.removeAttribute('data-note'); d.overlay.removeAttribute('tabindex');
  d.overlay.setAttribute('aria-hidden','true'); d.overlay.inert = true;
  d.overlay.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  Object.assign(d.overlay.style,{width:`${r.width}px`,left:`${r.left}px`,top:`${r.top}px`});
  document.body.append(d.overlay); d.el.classList.add('note-placeholder');
  d.hint = document.createElement('div'); d.hint.className = 'pickup-hint';
  d.hint.textContent = d.pointerType === 'mouse' ? 'Choose a column · Drop to place · Esc to cancel' : 'Release to place';
  document.body.append(d.hint); document.body.classList.add('holding-note');
  try { list.setPointerCapture(d.id); } catch {} vibrate(); d.raf = requestAnimationFrame(frame);
 }
 list.addEventListener('pointerdown', e => {
  if (finishing || active || !canInteract() || !e.isPrimary || e.button !== 0) return;
  const el = e.target.closest('.note');
  if (!el || e.target.closest('button,a,input,textarea,select,[data-no-swipe]')) return;
  if (e.pointerType !== 'mouse' && (e.clientX < EDGE || e.clientX > innerWidth-EDGE)) return;
  const wasOpen = el.hasAttribute('data-tray-open'); closeTray();
  if (wasOpen) { swallowNextClick(); return; }
  const d = active = { el,id:e.pointerId,pointerType:e.pointerType,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,mode:null,dx:0 };
  onBusy(true);
  if (e.pointerType !== 'mouse') d.timer = setTimeout(() => {
   if (canMove()) lift(d);
   else { swallowNextClick(); finish(true); onMenu(el.dataset.note); }
  }, 380);
 });
 list.addEventListener('pointermove', e => {
  const d = active; if (!d || d.id !== e.pointerId) return;
  d.x=e.clientX; d.y=e.clientY;
  const x=d.x-d.startX,y=d.y-d.startY;
  if (!d.mode && Math.hypot(x,y)>8) {
   clearTimeout(d.timer);
   if (d.pointerType==='mouse') { if(canMove())lift(d);else d.mode='scroll'; }
   else { d.mode=Math.abs(x)>Math.abs(y)*1.6?'swipe':'scroll';if(d.mode==='swipe')list.setPointerCapture(d.id); }
  }
  if (d.mode==='drag') { e.preventDefault();moveOverlay(d);preview(d); }
  if (d.mode==='swipe') {
   const width=d.el.querySelector('.tray').children.length*78;
   d.dx=x>0?Math.min(x,96):-Math.min(-x,width+20);
   d.el.querySelector('.note-card').style.transform=`translateX(${d.dx}px)`;
   d.el.dataset.reveal=x>0?(x>=72?'right':'right-pending'):'left';
  }
 });
 // touch-action preserves normal scrolling. Once a hold has picked up a card,
 // cancel native touch scrolling before it can cancel the pointer stream.
 list.addEventListener('touchmove', e => { if(e.cancelable&&(active?.mode==='drag'||active?.mode==='swipe'))e.preventDefault(); },{passive:false});
 list.addEventListener('dragstart', e => e.preventDefault());
 list.addEventListener('contextmenu', e => {
  const el=e.target.closest('.note');if(!el)return;e.preventDefault();
  if(!active&&!finishing&&canInteract())onMenu(el.dataset.note);
 });
 async function finish(cancel=false) {
  const d=active;if(!d)return;active=null;finishing=true;clearTimeout(d.timer);cancelAnimationFrame(d.raf);
  try { if(list.hasPointerCapture(d.id))list.releasePointerCapture(d.id); } catch {}
  const used=d.mode==='drag'||d.mode==='swipe';if(used)swallowNextClick();
  try {
   if(d.mode==='drag') {
    const r=d.el.getBoundingClientRect(),bounds=scroller.getBoundingClientRect();
    cancel=cancel||d.x<bounds.left||d.x>bounds.right||d.y<bounds.top||d.y>bounds.bottom;
    if(!cancel&&!reducedMotion())await d.overlay.animate([
     {left:d.overlay.style.left,top:d.overlay.style.top,transform:'scale(1.025) rotate(-1deg)'},
     {left:`${r.left}px`,top:`${r.top}px`,transform:'scale(1) rotate(0deg)'}
    ],{duration:140,easing:'ease-out',fill:'forwards'}).finished;
    d.overlay.remove();d.hint.remove();d.el.classList.remove('note-placeholder');document.body.classList.remove('holding-note');
    const from=d.items.indexOf(d.el),to=d.preview.indexOf(d.el);
    if(cancel){d.items.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));layout(d.items,d.originalColumns);}
    else if(from!==to||d.columns.get(d.el)!==d.originalColumns.get(d.el)){
     const column=d.columns.get(d.el),next=d.preview.slice(to+1).find(el=>d.columns.get(el)===column);
     const placement=d.count>1?{column:column/(d.count-1),columnCount:d.count,placements:d.items.map(el=>({id:el.dataset.note,column:d.originalColumns.get(el)/(d.count-1)}))}:{};
     onUsed();await onDrop(d.el.dataset.note,next?.dataset.note??null,placement);
    }
   } else if(d.mode==='swipe') {
    if(!cancel&&d.dx>=72){closeCard(d.el);onUsed();await onLike(d.el.dataset.note);}
    else if(!cancel&&d.dx<=-60){
     const width=d.el.querySelector('.tray').children.length*78;
     d.el.querySelector('.note-card').style.transform=`translateX(-${width}px)`;
     d.el.dataset.reveal='left';d.el.setAttribute('data-tray-open','');
     d.el.querySelector('.swipe-under').setAttribute('aria-hidden','false');
     d.el.querySelectorAll('[data-tray-action]').forEach(b=>b.tabIndex=0);
     openTray=()=>closeCard(d.el);onUsed();
    } else closeCard(d.el);
   }
  } catch(error) { if(d.items){d.items.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));layout(d.items,d.originalColumns);}onError(error.message); }
  finally {
   d.overlay?.remove();d.hint?.remove();d.el.classList.remove('note-placeholder');document.body.classList.remove('holding-note');
   // Let an ordinary tap's click reach the original card before adopting queued updates.
   if(!used)await new Promise(resolve=>setTimeout(resolve,0));
   finishing=false;onBusy(false);
  }
 }
 list.addEventListener('pointerup',e=>{if(active?.id===e.pointerId)finish();});
 list.addEventListener('pointercancel',e=>{if(active?.id===e.pointerId)finish(true);});
 // Transferring touch's implicit capture from a card to the list also emits this
 // event on the old target. Only losing the list's own capture cancels a gesture.
 list.addEventListener('lostpointercapture',e=>{if(e.target===list&&active?.id===e.pointerId)finish(true);});
 document.addEventListener('pointerup',e=>{if(active?.id===e.pointerId)finish();});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&active){e.preventDefault();e.stopImmediatePropagation();finish(true);}
 },true);
 window.addEventListener('blur',()=>finish(true));
 window.addEventListener('resize',()=>finish(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(true);});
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

