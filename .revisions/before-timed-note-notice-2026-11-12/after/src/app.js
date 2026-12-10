import './style.css';
import { renderSVG } from 'uqr';
import { PERSONAS, safeUrl, orderedNotes as sharedNoteOrder } from '../shared/state.js';
import { createDrawing, drawingSvg } from './drawing.js';
import { figureSvg, avatarSvg, PERSONA_NAMES } from './figures.js';
import { findReferences, passage, refKey, parseKey, label, suggestBooks, VERSIONS, versionName, setPreferredVersion, preferredVersion } from './bible.js';
import { noteGestures, closeTray, dragToDismiss, flick } from './gestures.js';

const paths = {
 arch:'M4 22V10a8 8 0 0 1 16 0v12M9 22V11a3 3 0 0 1 6 0v11',
 plus:'M12 5v14M5 12h14', close:'m6 6 12 12M18 6 6 18', down:'m6 9 6 6 6-6', left:'m15 5-7 7 7 7', right:'m9 5 7 7-7 7', up:'m6 15 6-6 6 6',
 book:'M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15',
 idea:'M5 4h14v17l-7-4-7 4Z',
 calendar:'M4 5h16v16H4ZM4 10h16M8 3v4M16 3v4',
 invite:'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6',
 people:'M15 21v-3a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v3M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 3a4 4 0 0 1 0 7M17 14a4 4 0 0 1 4 4v3',
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
 question:'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
 light:'M9 18h6M10 22h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2Z',
 note:'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z',
 reply:'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v4', send:'m22 2-7 20-4-9-9-4ZM22 2 11 13',
 sketch:'m4 17-1 4 4-1L20 7a2.1 2.1 0 0 0-3-3L4 17Zm10-10 3 3',
 image:'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M16 7h.01',
 more:'M5 12h.01M12 12h.01M19 12h.01', undo:'M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12h-2', trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 copy:'M8 8h12v12H8ZM16 8V4H4v12h4', check:'m5 12 4 4L19 6', export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', link:'m10 13 4-4M8 15l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 2 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0',
 edit:'m4 17-1 4 4-1L20 7a2.1 2.1 0 0 0-3-3L4 17Z', grip:'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', arrange:'M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4',
 pin:'M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12ZM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2', share:'M4 12v8h16v-8M12 3v13M7 8l5-5 5 5', search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.note}"/></svg>`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const trunc = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const storage = { get(k,f=null){try{return JSON.parse(localStorage.getItem(k)) ?? f}catch{return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}} };
// randomUUID needs a secure context; a phone on plain http over Wi‑Fi doesn't have one.
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const initialRoom = new URL(location.href).searchParams.get('room') || 'demo';
const room = /^[a-z0-9-]{4,48}$/.test(initialRoom) ? initialRoom : 'demo';
const identity = storage.get('chapter.identity') || {id:uuid(),token:uuid()+uuid(),name:'',persona:'lewis'};
storage.set('chapter.identity',identity);
setPreferredVersion(storage.get('chapter.bible','web'));
const touch = matchMedia('(pointer: coarse)').matches, reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let state, topicId = storage.get(`chapter.topic.${room}`), socket, reconnectTimer, pingTimer, reconnectAttempt=0, joined=false;
let selectedMember=null, questionMode=storage.get('chapter.questions','one'), noteInteraction=false, pendingState=null, connection='offline';
let sheetCleanup=null, sheetKind='', detailId=null, drawing=null, toastTimer, view='notebook', planTab='upcoming', planMonth=null, planDay=null, pastQuery='';
const seenNotes=new Set(),newNoteIds=new Set();
let noticeTopicId=topicId,newNoticeTimer;
const app=$('#app'), sheet=$('#sheet');

// Calendar days are local: a gathering on Thursday is Thursday wherever you are.
const localDay = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dayOf = t => t.date || localDay(new Date(t.createdAt));
const parseDay = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fmt = (s, opts) => new Intl.DateTimeFormat(undefined, opts).format(parseDay(s));
const daysFrom = s => Math.round((parseDay(s) - parseDay(localDay())) / 86400000);
const relativeDay = s => { const diff = daysFrom(s); return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : fmt(s, { weekday: 'short', day: 'numeric', month: 'short' }); };
// "Thu 19 Nov · in 6 days", "Today", "Tue 3 Nov".
const whenLabel = s => { const diff = daysFrom(s); return diff > 1 && diff < 21 ? `${fmt(s, { weekday: 'short', day: 'numeric', month: 'short' })} · in ${diff} days` : relativeDay(s); };
const clockLabel = hhmm => { if (!hhmm) return ''; const [h, m] = hhmm.split(':').map(Number); return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)); };
const time = t => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(t);

const topics=()=>state.topics.filter(t=>!t.deleted);
const byDate=()=>topics().sort((a,b)=>dayOf(a).localeCompare(dayOf(b))||a.createdAt-b.createdAt);
const topic=()=>topics().find(t=>t.id===topicId) || defaultTopic();
// Open on today's gathering, else the most recent one, else the next one.
function defaultTopic(){const today=localDay(),sorted=byDate();return sorted.find(t=>dayOf(t)===today)||sorted.filter(t=>dayOf(t)<today).at(-1)||sorted[0];}
const member=id=>state.members.find(m=>m.id===id) || {name:'Former member',persona:'lewis'};
const visibleNotes=(t=topic())=>t.notes.filter(n=>!n.deleted);
const questions=()=>visibleNotes().filter(n=>n.kind==='question');
const noteById=id=>topic().notes.find(n=>n.id===id&&!n.deleted);
// Early versions named everyone "You"; until they choose a name, they read as Guest.
const nameOf=id=>id===identity.id?'You':member(id).name==='You'?'Guest':member(id).name;
// Older notes kept a passage in a separate field; read it as part of the text.
const textOf=n=>n.kind==='reference'&&n.reference?`${n.reference}${n.body?' — '+n.body:''}`:n.body;
const counts=t=>{const live=visibleNotes(t),q=live.filter(n=>n.kind==='question').length,c=live.length-q;return [c?`${c} note${c>1?'s':''}`:'',q?`${q} question${q>1?'s':''}`:''].filter(Boolean).join(' · ');};
// Keep the same sequence on the server, in the notebook and in note detail.
function orderedNotes(){return sharedNoteOrder(topic().notes).filter(n=>!selectedMember||n.authorId===selectedMember);}

function toast(message,action){clearTimeout(toastTimer);const el=$('#toast');el.innerHTML=`<span>${esc(message)}</span>${action?`<button type="button">${esc(action.label)}</button>`:''}`;el.classList.add('visible');if(action)$('button',el).onclick=()=>{action.run();el.classList.remove('visible')};toastTimer=setTimeout(()=>el.classList.remove('visible'),action?7000:2600);}
function setConnection(value){connection=value;$$('.connection').forEach(el=>{el.dataset.status=value;});}
async function command(cmd){
 let response;try{response=await fetch(`/api/rooms/${room}/command`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({auth:{id:identity.id,token:identity.token},command:cmd})})}catch{throw new Error('No connection. Your text is still here — try again.');}
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Couldn’t save. Try again.');
 const latest=pendingState&&pendingState.revision>data.state.revision?pendingState:data.state;
 pendingState=null;adopt(latest);return data.state;
}
function adopt(next){if(state&&next.revision<state.revision)return;if(noteInteraction){if(!pendingState||next.revision>=pendingState.revision)pendingState=next;return;}
 if(state){
  let arrived=false;
  const previous=new Set(state.topics.find(t=>t.id===topicId)?.notes.map(n=>n.id)||[]);
  for(const n of next.topics.find(t=>t.id===topicId)?.notes||[])if(!previous.has(n.id)&&!n.deleted&&n.kind!=='question'&&n.authorId!==identity.id){newNoteIds.add(n.id);arrived=true;}
  if(arrived){clearTimeout(newNoticeTimer);newNoticeTimer=setTimeout(clearNewNotice,6000);}
 }
 state=next;if(!topics().some(t=>t.id===topicId))topicId=defaultTopic().id;if(!$('#table'))return;render();if(view==='plan')renderPlan();}
function connect(){
 clearTimeout(reconnectTimer);socket=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/api/rooms/${room}/socket`);
 socket.onopen=()=>{reconnectAttempt=0;setConnection('online');clearInterval(pingTimer);pingTimer=setInterval(()=>{if(socket.readyState===WebSocket.OPEN)socket.send('ping')},25000)};
 socket.onmessage=e=>{if(e.data==='pong')return;let data;try{data=JSON.parse(e.data)}catch{return}if(data.type!=='state'||data.state.revision<=state.revision)return;
  // Render incoming changes immediately. adopt() only defers during an active
  // pointer gesture, then applies the latest state automatically on release.
  adopt(data.state);
  if(data.actor&&data.action!=='join')gesture(data.actor,data.action==='reaction'?'nod':'write');
 };
 socket.onclose=()=>{clearInterval(pingTimer);setConnection('offline');reconnectTimer=setTimeout(connect,Math.min(20000,1000*2**reconnectAttempt++));};
 socket.onerror=()=>socket.close();
}

function renderShell(){
 app.innerHTML=`<header class="topbar"><button class="circle-button" data-action="circle-menu" aria-label="Circle menu">${icon('arch')}<span id="circle-name"></span>${icon('down')}</button><div class="topbar-actions"><span class="connection" data-status="${connection}" role="status">Offline</span><button class="top-button" data-action="plan" id="plan-button">${icon('calendar')}<span>Plan</span></button><button class="top-button" data-action="share">${icon('invite')}<span>Invite</span></button></div></header>
 <main class="room" id="room"><div class="table-wrap" id="table-wrap"><div class="council" id="council"></div><section class="table" id="table" aria-label="Notebook"><div class="notebook-scroll" id="notebook-scroll"><button class="mini-head" id="mini-head" data-action="to-top" aria-hidden="true" tabindex="-1"></button><header class="table-header" id="table-header"><div class="when-row"><button class="hop" data-action="hop" data-step="-1" aria-label="Previous gathering">${icon('left')}</button><button class="gathering-when" data-action="plan" id="gathering-when"></button><button class="hop" data-action="hop" data-step="1" aria-label="Next gathering">${icon('right')}</button></div><div class="title-row"><h1 id="topic-title"></h1><button class="icon-button strong" data-action="gathering-menu" aria-label="Edit this gathering">${icon('more')}</button></div><div class="gathering-meta" id="gathering-meta"></div></header><section class="questions" id="questions" aria-label="Questions"></section><section class="notes" aria-label="Notes"><div class="section-head" id="notes-head"></div><div id="notes-extra"></div><div class="note-list" id="notes"></div></section></div><footer class="table-footer"><button class="add-note" data-action="compose">${icon('plus')}Add note</button></footer></section></div></main>
 <section class="plan-view" id="plan-view" hidden aria-label="Plan"></section>`;
 // The slim title bar shows once the paper's own header has scrolled out of view.
 new IntersectionObserver(([e])=>$('#mini-head').classList.toggle('show',!e.isIntersecting),{root:$('#notebook-scroll')}).observe($('#topic-title'));
 // One controller survives re-renders; full cards stay in their normal layout.
 noteGestures($('#notes'),{
  scroller:$('#notebook-scroll'),canMove:()=>joined&&!selectedMember,canInteract:()=>joined,
  layout:(cards,placement)=>masonry(cards,placement),onDrop:moveNote,onLike:id=>react(id,'heart'),onMenu:openNoteMenu,
  onError:message=>toast(message),onUsed:tipSeen,
  onBusy:busy=>{noteInteraction=busy;if(!busy){if(pendingState){const next=pendingState;pendingState=null;adopt(next);}}},
 });
 render();
}

// People at the table: you first, then whoever wrote most recently.
function tableOrder(){const last=new Map();for(const n of topic().notes){if(n.deleted)continue;for(const e of [n,...n.replies])last.set(e.authorId,Math.max(last.get(e.authorId)||0,e.createdAt));}
 return [...state.members].sort((a,b)=>(b.id===identity.id)-(a.id===identity.id)||(last.get(b.id)||0)-(last.get(a.id)||0)||(a.joinedAt||0)-(b.joinedAt||0));}
function renderCouncil(){
 const max=innerWidth<=600?5:7,people=tableOrder(),shown=people.slice(0,people.length>max?max-1:max),extra=people.length-shown.length;
 if(selectedMember&&!shown.some(m=>m.id===selectedMember)){const m=people.find(m=>m.id===selectedMember);if(m)shown[shown.length-1]=m;}
 const key=shown.map(m=>`${m.id}:${m.persona}:${m.name}`).join('|')+`|${extra}|${selectedMember}`;if(renderCouncil.key===key)return;renderCouncil.key=key;
 $('#council').innerHTML=shown.map((m,i)=>`<button class="companion ${selectedMember===m.id?'selected':''}" style="--i:${i}" data-action="focus-member" data-member="${m.id}" aria-pressed="${selectedMember===m.id}" aria-label="${esc(nameOf(m.id))}, ${PERSONA_NAMES[m.persona]}. Show their notes">${figureSvg(m.persona)}<span class="companion-name">${esc(nameOf(m.id).split(' ')[0])}</span></button>`).join('')
  +(extra?`<button class="companion more" data-action="people" aria-label="${extra} more people">+${extra}</button>`:'')
  +(shown.length<2?`<button class="companion empty" data-action="share" aria-label="Invite someone">${icon('plus')}<span class="companion-name">Invite</span></button>`:'');
}
// Someone at the table blinks every couple of seconds.
if(!reduceMotion)setInterval(()=>{if(document.hidden)return;const all=$$('.companion[data-member]'),el=all[Math.floor(Math.random()*all.length)];if(!el)return;el.classList.add('blink');setTimeout(()=>el.classList.remove('blink'),140);},1700);
function gesture(id,type){const el=$(`.companion[data-member="${CSS.escape(id)}"]`);if(!el)return;el.classList.remove('nod','write');void el.offsetWidth;el.classList.add(type);setTimeout(()=>el.classList.remove(type),1600);}

// Note text with Bible references marked up; the passages themselves are shown separately.
function richText(text){const refs=findReferences(text);let out='',i=0;for(const r of refs){out+=esc(text.slice(i,r.index))+`<button type="button" class="verse-ref" data-action="open-verse" data-ref="${refKey(r)}">${esc(r.text)}</button>`;i=r.index+r.length;}return out+esc(text.slice(i));}
function versesHtml(text,{max=3,compact=true}={}){const seen=new Set(),refs=findReferences(text).filter(r=>{const k=refKey(r);if(seen.has(k))return false;seen.add(k);return true}).slice(0,max);
 return refs.map(r=>`<figure class="verse ${compact?'compact':''}" data-ref="${refKey(r)}"><blockquote class="verse-text">…</blockquote><figcaption>${esc(label(r))}<button type="button" class="version-tag" data-action="open-verse" data-ref="${refKey(r)}" aria-label="Read ${esc(label(r))} in another version">${versionName(r.version||preferredVersion())}</button></figcaption></figure>`).join('');}
// Passages load from the bundled translations after render; cards show the first few verses.
function hydrateVerses(root=document,version){const jobs=[];for(const el of $$('.verse[data-ref]:not([data-loaded])',root)){el.dataset.loaded='1';const compact=el.classList.contains('compact'),r=parseKey(el.dataset.ref);
 jobs.push(passage(r,version||undefined).then(vs=>{const shown=compact?vs.slice(0,4):vs,multi=vs.length>1,chapters=new Set(vs.map(v=>v.chapter)).size>1;
  $('.verse-text',el).innerHTML=shown.map(v=>`${multi?`<sup>${chapters&&v.verse===1?v.chapter+':':''}${v.verse}</sup>`:''}${esc(v.text)}`).join(' ')+(compact&&vs.length>shown.length?`<span class="verse-more"> … ${vs.length-shown.length} more</span>`:'');})
  .catch(()=>{$('.verse-text',el).textContent='This passage couldn’t be loaded.';}));}
 return Promise.all(jobs);}

function reactionButton(n,r,{label:showLabel=false}={}){const count=n.reactions[r].length,active=n.reactions[r].includes(identity.id),names={heart:'Like',question:'Bring up',light:'Insight'};
 return `<button class="reaction ${active?'active':''}" data-action="react" data-note="${n.id}" data-reaction="${r}" aria-pressed="${active}" aria-label="${names[r]}${count?`, ${count}`:''}" title="${names[r]}">${icon(r)}${count?`<span>${count}</span>`:''}${showLabel?`<span class="reaction-label">${names[r]}</span>`:''}</button>`;}
function answeringChip(n){const q=n.questionId&&noteById(n.questionId);return q?`<button class="answering" data-action="open-note" data-note="${q.id}">${icon('question')}<span>${esc(trunc(q.body,70))}</span></button>`:'';}
function noteCard(n,i=0){const fresh=!seenNotes.has(n.id),text=textOf(n),others=['question','light'].filter(r=>n.reactions[r].length),own=n.authorId===identity.id,last=n.replies.at(-1);
 return `<article class="note ${fresh?'fresh':''}" ${fresh?`style="--i:${Math.min(i,8)}"`:''} data-kind="${n.kind}" data-note="${n.id}" data-position="${i}" tabindex="0" aria-label="Note by ${esc(nameOf(n.authorId))}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight">
  <div class="swipe-under" aria-hidden="true"><span class="under-like">${icon('heart')}${n.reactions.heart.includes(identity.id)?'Unlike':'Like'}</span><div class="tray" data-no-swipe><button data-tray-action data-action="open-reply" data-note="${n.id}" tabindex="-1">${icon('reply')}Reply</button><button data-tray-action data-action="save-idea" data-note="${n.id}" tabindex="-1">${icon('idea')}Save</button>${own?`<button class="danger" data-tray-action data-action="delete-note" data-note="${n.id}" tabindex="-1">${icon('trash')}Delete</button>`:''}</div></div>
  <div class="note-card"><header class="note-head">${avatarSvg(member(n.authorId).persona,26)}<span class="note-author">${esc(nameOf(n.authorId))}</span><span class="note-time">${time(n.createdAt)}${n.editedAt?' · edited':''}</span></header>
  ${answeringChip(n)}${n.kind==='sketch'?drawingSvg(n.drawing,n.sketchLabels):''}${n.kind==='image'?`<img class="note-image" src="${esc(n.image)}" alt="${esc(n.body||'Photo')}" loading="lazy">`:''}
  ${text?`<p class="note-body">${richText(text)}</p>${text.length>300?'<span class="read-more">Read more</span>':''}`:''}${versesHtml(text,{max:2})}
  ${last?`<p class="reply-preview"><b>${esc(nameOf(last.authorId))}</b> ${esc(trunc(last.body,90))}${n.replies.length>1?` <span>· ${n.replies.length} replies</span>`:''}</p>`:''}
  <footer class="note-actions" data-no-swipe>${reactionButton(n,'heart')}${others.map(r=>reactionButton(n,r)).join('')}<button class="reply-button" data-action="open-reply" data-note="${n.id}" aria-label="Reply${n.replies.length?`, ${n.replies.length} replies`:''}">${icon('reply')}${n.replies.length?`<span>${n.replies.length}</span>`:''}</button><button class="more-button" data-action="note-menu" data-note="${n.id}" aria-label="More actions">${icon('more')}</button></footer></div></article>`;}
let renderVersion=0;
function readingPosition(scroll){
 if(scroll.scrollTop<8)return null;
 const bounds=scroll.getBoundingClientRect(),top=bounds.top+48;
 const candidates=$$('article[data-note]',scroll).map(el=>({id:el.dataset.note,rect:el.getBoundingClientRect()}))
  .filter(({rect})=>rect.bottom>top&&rect.top<bounds.bottom).sort((a,b)=>Math.abs(a.rect.top-top)-Math.abs(b.rect.top-top));
 return candidates.length?{id:candidates[0].id,offset:candidates[0].rect.top-bounds.top}:null;
}
function restoreReading(scroll,anchor,fallback){
 const card=anchor&&$(`article[data-note="${CSS.escape(anchor.id)}"]`,scroll);
 const top=card?scroll.scrollTop+card.getBoundingClientRect().top-scroll.getBoundingClientRect().top-anchor.offset:fallback;
 scroll.scrollTo({top,behavior:'instant'});
}
function render(){
 if(noteInteraction)return;closeTray();
 const version=++renderVersion;
 const scroll=$('#notebook-scroll'),scrollTop=scroll.scrollTop,anchor=readingPosition(scroll),t=topic(),sorted=byDate(),at=sorted.indexOf(t);topicId=t.id;
 $('#circle-name').textContent=state.name;$('#topic-title').textContent=t.title;$('#mini-head').innerHTML=`<span>${esc(relativeDay(dayOf(t)))}</span>${esc(t.title)}`;
 $('#gathering-when').innerHTML=`${icon('calendar')}${esc(whenLabel(dayOf(t)))}${room==='demo'?'<span class="sample">Sample</span>':''}`;
 $$('.hop').forEach(b=>{const to=sorted[at+ +b.dataset.step];b.disabled=!to;b.title=to?`${relativeDay(dayOf(to))}: ${to.title}`:'';});
 $('#gathering-meta').innerHTML=[t.time||t.place?`<span>${[t.time&&`${icon('clock')}${clockLabel(t.time)}`,t.place&&`${icon('pin')}${esc(t.place)}`].filter(Boolean).join('<i></i>')}</span>`:'',t.reading?`<span class="reading">${icon('book')}Reading: ${richText(t.reading)}</span>`:''].join('');
 renderCouncil();renderQuestions();
 const notes=orderedNotes(),who=selectedMember&&nameOf(selectedMember),total=visibleNotes().filter(n=>n.kind!=='question').length;
 $('#notes-head').innerHTML=selectedMember?`<h2>${who==='You'?'Your notes':`${esc(who)}’s notes`}</h2><button class="chip" data-action="clear-member">${icon('close')}Everyone</button>`
  :`<h2>Notes${total?` <span class="count">${total}</span>`:''}</h2>`;
 $('#notes-extra').innerHTML=selectedMember&&!notes.length?`<p class="empty-line">${who==='You'?'You haven’t':`${esc(who)} hasn’t`} added notes yet.</p>`
  :(!selectedMember&&!storage.get('chapter.tip.pickup')&&notes.length?`<p class="gesture-tip" id="gesture-tip"><span>${touch?'Hold a note to move it. Swipe for actions.':'Drag a note into any column. Alt + arrow keys work too.'}</span><button class="icon-button" data-action="dismiss-tip" aria-label="Dismiss tip">${icon('close')}</button></p>`:'');
 const box=$('#notes');
 box.innerHTML=notes.map((n,i)=>noteCard(n,i)).join('')||(selectedMember?'':`<div class="empty-state">${icon('note')}<p>No notes yet.</p><button class="secondary" data-action="compose">${icon('plus')}Add the first note</button><p class="small-text">Mention a verse like <b>John 3:16</b> and its text appears with your note.</p></div>`);
 visibleNotes().forEach(n=>seenNotes.add(n.id));
 masonry();restoreReading(scroll,anchor,scrollTop);renderNewNotice();
 // Verse hydration changes card heights. Keep the same reading position only if
 // the reader has not scrolled elsewhere and a newer render has not superseded us.
 const restoredTop=scroll.scrollTop;
 hydrateVerses($('#table')).then(()=>{
  if(version!==renderVersion||noteInteraction)return;
  const keepPosition=Math.abs(scroll.scrollTop-restoredTop)<1;
  masonry();if(keepPosition)restoreReading(scroll,anchor,scrollTop);renderNewNotice();
 });
}
// Preserve a chosen column independently of the sequence within it. Before the
// first spatial move, unplaced notes use the existing balanced layout.
function masonry(cards,placement){const box=$('#notes');if(!box||(!Array.isArray(cards)&&noteInteraction))return;
 const focused=box.contains(document.activeElement)?document.activeElement:null;
 cards=Array.isArray(cards)?cards:$$('.note',box).sort((a,b)=>+a.dataset.position-+b.dataset.position);
 const w=box.clientWidth,cols=w>=900?3:w>=540?2:1;
 cards.forEach(c=>box.append(c));$$('.masonry-col',box).forEach(c=>c.remove());box.classList.toggle('masonry',cols>1);box.dataset.columns=cols;
 if(cols>1){const heights=Array(cols).fill(0),columns=[...Array(cols)].map((_,i)=>{const c=document.createElement('div');c.className='masonry-col';c.dataset.column=i;box.append(c);return c;});
 for(const card of cards){const saved=noteById(card.dataset.note)?.column,index=placement?.get(card)??(Number.isFinite(saved)?Math.round(saved*(cols-1)):heights.indexOf(Math.min(...heights)));
 card.dataset.column=index;columns[index].append(card);heights[index]+=card.offsetHeight+10;}}
 else cards.forEach(c=>c.dataset.column='0');
 focused?.focus({preventScroll:true});
}
function currentPlacement(){const box=$('#notes'),count=+box.dataset.columns||1;return count>1?{columnCount:count,placements:$$('.note',box).map(el=>({id:el.dataset.note,column:+el.dataset.column/(count-1)}))}:{};}
let resizeTimer;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{renderCouncil.key='';if($('#table'))render();},150);});

function renderQuestions(){const qs=questions().filter(n=>!selectedMember||n.authorId===selectedMember),el=$('#questions'),open=questionMode!=='hidden',mode=questionMode==='one'&&qs.length>1?'one':'all';
 const head=`<div class="section-head"><button class="section-toggle" data-action="question-mode" data-mode="${open?'hidden':'all'}" aria-expanded="${open}"><h2>Questions${qs.length?` <span class="count">${qs.length}</span>`:''}</h2>${qs.length?icon(open?'down':'right'):''}</button>${open&&qs.length>1?`<div class="segmented" role="group" aria-label="Show questions">${[['all','All'],['one','One at a time']].map(([m,l])=>`<button data-action="question-mode" data-mode="${m}" aria-pressed="${mode===m}">${l}</button>`).join('')}</div>`:''}</div>`;
 const answers=q=>visibleNotes().filter(n=>n.questionId===q.id).length;
 const card=n=>`<article class="question-card" data-note="${n.id}" tabindex="0"><p>${richText(textOf(n))}</p><footer>${avatarSvg(member(n.authorId).persona,20)}<span>${esc(nameOf(n.authorId))}</span><span class="spacer"></span>${answers(n)?`<span>${answers(n)} answer${answers(n)>1?'s':''}</span>`:''}${n.replies.length?`${icon('reply')}${n.replies.length}`:''}</footer></article>`;
 let body='';
 if(!qs.length)body=selectedMember?'':`<button class="ask-row" data-action="compose-question">${icon('question')}Ask a question</button>`;
 else if(!open)body='';
 else if(mode==='all')body=`<div class="question-list">${qs.map(card).join('')}</div>`;
 else body=`<div class="question-track" id="question-track">${qs.map(card).join('')}</div><div class="question-pager"><button class="icon-button" data-action="question-step" data-step="-1" aria-label="Previous question">${icon('left')}</button><span id="question-count">1 of ${qs.length}</span><button class="icon-button" data-action="question-step" data-step="1" aria-label="Next question">${icon('right')}</button></div>`;
 el.innerHTML=head+body+(qs.length&&open&&!selectedMember?`<button class="ask-row subtle" data-action="compose-question">${icon('plus')}Ask a question</button>`:'');
 const track=$('#question-track');if(track){const sync=()=>{const i=Math.round(track.scrollLeft/track.clientWidth);$('#question-count').textContent=`${i+1} of ${qs.length}`;};track.addEventListener('scroll',sync,{passive:true});}
}
// New notes are already rendered; briefly announce arrivals at any scroll position.
function clearNewNotice(){clearTimeout(newNoticeTimer);newNoteIds.clear();$('.new-notes')?.remove();}
function renderNewNotice(){
 if(noteInteraction||!$('#table'))return;
 if(noticeTopicId!==topicId){clearNewNotice();noticeTopicId=topicId;}
 for(const id of newNoteIds)if(!noteById(id))newNoteIds.delete(id);
 const count=orderedNotes().filter(n=>newNoteIds.has(n.id)).length;
 let button=$('.new-notes');if(!count){button?.remove();return;}
 if(!button){button=document.createElement('button');button.className='new-notes';button.dataset.action='new-notes';$('#table').append(button);}
 button.textContent=`${count} new note${count===1?'':'s'}`;
 button.setAttribute('aria-label',`Jump to ${count} new note${count===1?'':'s'}`);
}
function tipSeen(){if(!storage.get('chapter.tip.pickup')){storage.set('chapter.tip.pickup',true);$('#gesture-tip')?.remove();}}

// Sheets: a bottom sheet on phones (drag down to close), a dialog on wider screens.
function openSheet(title,content,kind='generic',{closable=true,action=''}={}){
 closeTray();
 if(sheet.open){sheetCleanup?.();sheetCleanup=null;}else{sheet.showModal();document.body.classList.add('sheet-open');}
 sheetKind=kind;sheet.dataset.kind=kind;sheet.style.transform='';sheet.dataset.closable=closable;
 sheet.innerHTML=`<div class="sheet-grip" aria-hidden="true"></div><div class="sheet-head">${closable?`<button class="icon-button" data-action="close-sheet" aria-label="Close">${icon('close')}</button>`:''}<h2 id="sheet-title">${title}</h2>${action}</div><div class="sheet-content">${content}<p class="inline-error" id="sheet-error" role="alert"></p></div>`;
 sheet.scrollTop=0;
 if(closable){dragToDismiss(sheet,$('.sheet-head',sheet),closeSheet);dragToDismiss(sheet,$('.sheet-grip',sheet),closeSheet);}
}
function closeSheet(){sheet.close();cleanupSheet()}
function cleanupSheet(){sheetCleanup?.();sheetCleanup=null;drawing=null;sheetKind='';detailId=null;sheet.style.transform='';document.body.classList.remove('sheet-open');}
sheet.addEventListener('close',cleanupSheet);
sheet.addEventListener('cancel',e=>{if(sheet.dataset.closable==='false')e.preventDefault();});
sheet.addEventListener('click',e=>{if(e.target===sheet&&sheet.dataset.closable!=='false'){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet()}});
function formHandler(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const submit=$(`[type=submit][form="${form.id}"]`)||$('[type=submit]',form);if(submit)submit.disabled=true;const err=$('#sheet-error');if(err)err.textContent='';try{await fn(new FormData(form))}catch(error){if($('#sheet-error'))$('#sheet-error').textContent=error.message;else toast(error.message)}finally{if(submit)submit.disabled=false}})}

// Typing help for verses: book-name suggestions and a live preview of quoted passages.
function verseAssist(textarea,preview,suggest){let timer,frag='';
 const update=()=>{clearTimeout(timer);timer=setTimeout(()=>{
  // The book being typed may be one word ("joh"), or more ("1 co", "song of").
  const before=textarea.value.slice(0,textarea.selectionStart),words=before.split(/\s+/);let books=[];frag='';
  if(!/\s$/.test(before))for(let k=Math.min(3,words.length);k>=1;k--){const cand=words.slice(-k).join(' ');if(!/^([1-3]\s?)?[A-Za-z][A-Za-z ]*$/.test(cand))continue;const found=suggestBooks(cand).filter(b=>b.toLowerCase()!==cand.toLowerCase());if(found.length){books=found;frag=cand;break;}}
  suggest.innerHTML=books.map(b=>`<button type="button" class="chip" data-book="${esc(b)}">${icon('book')}${esc(b)}</button>`).join('');
  const html=versesHtml(textarea.value,{max:3});if(preview.dataset.html!==html){preview.dataset.html=html;preview.innerHTML=html;hydrateVerses(preview);}
 },120);};
 suggest.addEventListener('pointerdown',e=>e.preventDefault());
 suggest.addEventListener('click',e=>{const b=e.target.closest('[data-book]');if(!b)return;const pos=textarea.selectionStart;textarea.setRangeText(`${b.dataset.book} `,pos-frag.length,pos,'end');textarea.focus();update();});
 textarea.addEventListener('input',update);textarea.addEventListener('click',update);update();
}

const kinds={thought:['note','Note'],question:['question','Question'],sketch:['sketch','Sketch'],image:['image','Photo']};
function openComposer(kind='thought',draft={}){
 const qs=kind==='question'?[]:questions();let questionId=draft.questionId||'';
 openSheet(kind==='question'?'New question':'New note',`<div class="kind-tabs" role="tablist" aria-label="Type">${Object.entries(kinds).map(([k,[i,l]])=>`<button class="kind-tab ${kind===k?'active':''}" role="tab" aria-selected="${kind===k}" data-action="compose-kind" data-kind="${k}">${icon(i)}${l}</button>`).join('')}</div>
  <form id="compose-form">${kind==='sketch'?`<div class="canvas-wrap"><canvas class="draw-canvas" aria-label="Drawing area"></canvas><span class="draw-hint">Draw here</span></div><div class="draw-tools">${['#293d35','#8e4145','#8b9365','#a58255'].map((c,i)=>`<button type="button" class="color-choice ${i===0?'active':''}" style="--color:${c}" data-action="draw-color" data-color="${c}" aria-label="${['Green','Red','Olive','Brown'][i]}" aria-pressed="${i===0}"></button>`).join('')}<button type="button" class="chip" data-action="draw-width" aria-pressed="false">Thick</button><span class="spacer"></span><button type="button" class="icon-button" data-action="draw-undo" aria-label="Undo">${icon('undo')}</button><button type="button" class="icon-button" data-action="draw-clear" aria-label="Clear">${icon('trash')}</button></div>`:''}
  ${kind==='image'?`<label class="image-upload">${icon('image')}<span>Choose a photo</span><input type="file" name="imagefile" accept="image/png,image/jpeg,image/webp"></label><img class="upload-preview" alt="" ${draft.image?`src="${draft.image}"`:'hidden'}>`:''}
  <textarea name="body" class="compose-text" maxlength="4000" ${['thought','question'].includes(kind)?'required':''} aria-label="${kind==='question'?'Question':'Text'}" placeholder="${kind==='question'?'What would you like to ask?':kind==='thought'?'Write a note. Mention a verse like John 3:16 to quote it.':'Add a caption (optional)'}">${esc(draft.body||'')}</textarea>
  <div class="book-suggest" id="book-suggest"></div><div class="verse-preview" id="verse-preview"></div>
  ${qs.length?`<div class="answer-pick"><div class="field-label">Answering a question? <span class="optional">Optional</span></div><div class="chip-row" id="answer-pick">${qs.map(q=>`<button type="button" class="chip" data-question="${q.id}" aria-pressed="${q.id===questionId}">${esc(trunc(q.body,48))}</button>`).join('')}</div></div>`:''}
  </form>`,'compose',{action:'<button type="submit" form="compose-form" class="primary small">Post</button>'});
 let imageData=draft.image||'';
 $('#answer-pick')?.addEventListener('click',e=>{const b=e.target.closest('[data-question]');if(!b)return;questionId=questionId===b.dataset.question?'':b.dataset.question;$$('#answer-pick [data-question]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.question===questionId));});
 if(kind==='sketch'){drawing=createDrawing($('.draw-canvas'),draft.drawing||[]);sheetCleanup=()=>drawing?.destroy();}
 if(kind==='image')$('[name=imagefile]').onchange=async e=>{try{imageData=await resizeImage(e.target.files[0]);$('.upload-preview').src=imageData;$('.upload-preview').hidden=false;$('#sheet-error').textContent=''}catch(error){imageData='';$('#sheet-error').textContent=error.message}};
 const text=$('.compose-text');verseAssist(text,$('#verse-preview'),$('#book-suggest'));if(!touch&&kind!=='sketch')text.focus();
 openComposer.questionId=()=>questionId;
 formHandler($('#compose-form'),async data=>{const cmd={type:'add-note',topicId,kind,body:data.get('body')};if(questionId)cmd.questionId=questionId;if(kind==='sketch')cmd.drawing=drawing.strokes;if(kind==='image'){if(!imageData)throw new Error('Choose a photo first.');cmd.image=imageData;}
  await command(cmd);closeSheet();gesture(identity.id,'write');toast(kind==='question'?'Question added':'Posted');if(kind!=='question')$('#notebook-scroll').scrollTo({top:0,behavior:'smooth'});});
}
async function resizeImage(file){if(!file)throw new Error('Choose a photo first.');if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose a PNG, JPEG or WebP under 5 MB.');const bmp=await createImageBitmap(file);const scale=Math.min(1,1100/Math.max(bmp.width,bmp.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bmp.width*scale);canvas.height=Math.round(bmp.height*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#faf8f1';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();let out;for(const q of [.82,.65,.45,.25]){out=canvas.toDataURL('image/jpeg',q);if(out.length<245000)return out}throw new Error('This photo is too large. Try cropping it.');}

// A note on its own: full passages, reactions, replies. Swipe sideways for the next note.
function openNote(id,{reply=false,keep=''}={}){
 const n=noteById(id);if(!n){toast('This note was deleted.');return}detailId=id;const text=textOf(n),own=n.authorId===identity.id,list=n.kind==='question'?questions():orderedNotes(),i=list.findIndex(x=>x.id===id);
 const likers=n.reactions.heart.map(nameOf),answers=n.kind==='question'?visibleNotes().filter(x=>x.questionId===n.id):[];
 openSheet(n.kind==='question'?'Question':'Note',`<div class="detail" id="detail"><header class="detail-author">${avatarSvg(member(n.authorId).persona,34)}<div><b>${esc(nameOf(n.authorId))}</b><span>${esc(relativeDay(dayOf(topic())))} · ${time(n.createdAt)}${n.editedAt?' · edited':''}</span></div><span class="spacer"></span><button class="icon-button" data-action="detail-step" data-step="-1" aria-label="Previous" ${i<=0?'disabled':''}>${icon('left')}</button><button class="icon-button" data-action="detail-step" data-step="1" aria-label="Next" ${i<0||i>=list.length-1?'disabled':''}>${icon('right')}</button></header>
  ${answeringChip(n)}${n.drawing?`<div class="detail-sketch">${drawingSvg(n.drawing,n.sketchLabels)}</div>`:''}${n.image?`<img class="detail-image" src="${esc(n.image)}" alt="${esc(n.body||'Photo')}">`:''}
  ${text?`<p class="detail-text ${n.kind==='question'?'detail-question':''}">${richText(text)}</p>`:''}${versesHtml(text,{max:6,compact:false})}${safeUrl(n.url)&&!/biblegateway/.test(n.url)?`<a class="detail-link" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${icon('link')}Open link</a>`:''}
  <div class="detail-reactions">${['heart','question',...(n.reactions.light.length?['light']:[])].map(r=>reactionButton(n,r,{label:true})).join('')}</div>${likers.length?`<p class="likers">Liked by ${esc(likers.join(', '))}</p>`:''}
  <div class="detail-tools">${n.kind==='question'?`<button class="text-button" data-action="answer-question" data-note="${id}">${icon('note')}Answer this</button>`:''}<button class="text-button" data-action="save-idea" data-note="${id}">${icon('idea')}Save as topic idea</button>${own?`<button class="text-button" data-action="edit-note" data-note="${id}">${icon('edit')}Edit</button><button class="text-button danger" data-action="delete-note" data-note="${id}">${icon('trash')}Delete</button>`:''}</div></div>
  ${n.kind==='question'?`<section class="replies"><h3>Answers${answers.length?` <span class="count">${answers.length}</span>`:''}</h3>${answers.map(a=>`<button class="answer-row" data-action="open-note" data-note="${a.id}">${avatarSvg(member(a.authorId).persona,24)}<span><b>${esc(nameOf(a.authorId))}</b> ${esc(trunc(textOf(a)||'Sketch',100))}</span></button>`).join('')||'<p class="small-text">No notes answer this yet.</p>'}</section>`:''}
  <section class="replies"><h3>Replies${n.replies.length?` <span class="count">${n.replies.length}</span>`:''}</h3>${n.replies.map(r=>`<div class="reply">${avatarSvg(member(r.authorId).persona,24)}<div><div class="reply-author">${esc(nameOf(r.authorId))} <span>${time(r.createdAt)}</span></div><p>${richText(r.body)}</p>${versesHtml(r.body,{max:2})}</div></div>`).join('')||'<p class="small-text">No replies yet.</p>'}</section>
  <form class="reply-form" id="reply-form"><div class="reply-row"><textarea class="plain-input" name="body" required maxlength="2000" aria-label="Reply" placeholder="Reply…">${esc(keep)}</textarea><button class="icon-button send" type="submit" aria-label="Send reply">${icon('send')}</button></div><div class="book-suggest" id="reply-suggest"></div><div class="verse-preview" id="reply-preview"></div></form>`,'note');
 detailId=id;hydrateVerses(sheet);flick($('#detail'),{onNext:()=>step(1),onPrev:()=>step(-1)});
 const box=$('#reply-form textarea');verseAssist(box,$('#reply-preview'),$('#reply-suggest'));if(reply){box.focus();box.scrollIntoView({block:'center'});}
 formHandler($('#reply-form'),async data=>{await command({type:'reply',topicId,noteId:id,body:data.get('body')});openNote(id);gesture(identity.id,'write');});
}
function step(d){const n=noteById(detailId),list=n?.kind==='question'?questions():orderedNotes(),i=list.findIndex(x=>x.id===detailId),next=list[i+d];if(next)openNote(next.id);}
function openNoteMenu(id){const n=noteById(id);if(!n)return;const own=n.authorId===identity.id,liked=n.reactions.heart.includes(identity.id);
 openSheet('Note',`<div class="menu-list"><button data-action="react" data-note="${id}" data-reaction="heart" data-close="1">${icon('heart')}${liked?'Unlike':'Like'}</button><button data-action="open-reply" data-note="${id}">${icon('reply')}Reply</button><button data-action="save-idea" data-note="${id}" data-close="1">${icon('idea')}Save as topic idea</button>${n.kind!=='question'&&!selectedMember?moveActions(id):''}<button data-action="copy-note" data-note="${id}">${icon('copy')}Copy text</button>${own?`<button data-action="edit-note" data-note="${id}">${icon('edit')}Edit</button><button class="danger" data-action="delete-note" data-note="${id}">${icon('trash')}Delete</button>`:''}</div>`,'menu');}
async function react(id,reaction){tipSeen();try{const was=noteById(id)?.reactions[reaction].includes(identity.id);await command({type:'reaction',topicId,noteId:id,reaction});gesture(identity.id,'nod');if(!was)$(`.note[data-note="${id}"] .reaction[data-reaction="${reaction}"]`)?.classList.add('pop');if(sheetKind==='note'&&detailId===id)openNote(id,{keep:$('#reply-form textarea')?.value||''});}catch(e){toast(e.message)}}
// A passage on its own, readable in any bundled version.
function openPassage(key,version){const r=parseKey(key),v=version||r.version||preferredVersion();
 openSheet(esc(label(r)),`<div class="version-chips" role="group" aria-label="Bible version">${Object.entries(VERSIONS).map(([id,x])=>`<button class="chip" data-action="passage-version" data-ref="${key}" data-version="${id}" aria-pressed="${id===v}">${x.short}</button>`).join('')}</div><figure class="verse" data-ref="${key}"><blockquote class="verse-text">…</blockquote><figcaption>${esc(VERSIONS[v].name)} · public domain</figcaption></figure>`,'passage');hydrateVerses(sheet,v);}
function openVersions(){const v=preferredVersion();openSheet('Bible version',`<p class="sheet-intro">Verses in notes show in this version, unless the writer named one (like “John 3:16 KJV”).</p><div class="options">${Object.entries(VERSIONS).map(([id,x])=>`<button class="option ${id===v?'active':''}" data-action="set-version" data-version="${id}" aria-pressed="${id===v}"><b>${x.name}</b><span>${x.short} · ${x.note}</span>${id===v?icon('check'):''}</button>`).join('')}</div><p class="small-text">All versions here are public domain. Licensed versions like the ESV or NIV aren’t included.</p>`,'versions');}

// Plan: its own full-screen view, so long lists of gatherings have room.
function showPlan(push=true){view='plan';closeTray();$('#plan-button')?.setAttribute('aria-current','page');if(push&&location.hash!=='#plan')history.pushState({view:'plan'},'','#plan');$('#room').hidden=true;$('#plan-view').hidden=false;renderPlan();$('#plan-view').scrollTop=0;}
function showNotebook(){view='notebook';$('#plan-button')?.removeAttribute('aria-current');$('#plan-view').hidden=true;$('#room').hidden=false;renderCouncil.key='';render();}
addEventListener('popstate',()=>{if(location.hash==='#plan'){if(view!=='plan')showPlan(false);}else if(view==='plan')showNotebook();});
const dateBlock=s=>`<span class="date-block"><b>${fmt(s,{day:'numeric'})}</b><small>${fmt(s,{weekday:'short'})}</small></span>`;
const gatheringRow=t=>`<button class="gathering-row ${t.id===topicId?'current':''}" data-action="switch-topic" data-topic="${t.id}">${dateBlock(dayOf(t))}<span class="row-main"><span class="row-title">${esc(t.title)}</span><span class="row-meta">${esc([t.series&&`Weekly · ${t.series.n} of ${t.series.of}`,t.time&&clockLabel(t.time),t.place].filter(Boolean).join(' · '))}</span>${counts(t)?`<span class="row-meta">${esc(counts(t))}</span>`:''}</span>${icon('right')}</button>`;
function grouped(list){const groups=new Map();for(const t of list){const k=fmt(dayOf(t),{month:'long',year:'numeric'});if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);}return [...groups].map(([k,ts])=>`<h3 class="month-head">${esc(k)}</h3>${ts.map(gatheringRow).join('')}`).join('');}
function renderPlan(){
 const el=$('#plan-view'),today=localDay(),sorted=byDate(),upcoming=sorted.filter(t=>dayOf(t)>=today),past=sorted.filter(t=>dayOf(t)<today).reverse(),ideas=state.themes.filter(t=>t.status==='suggested');
 const tabs=[['upcoming','Upcoming'],['past','Past'],['calendar','Calendar']];
 let body='';
 if(planTab==='upcoming'){
  const next=upcoming[0];
  body=next?`<article class="next-card"><div class="next-date"><b>${fmt(dayOf(next),{day:'numeric'})}</b><span>${fmt(dayOf(next),{month:'short'})}</span><small>${fmt(dayOf(next),{weekday:'short'})}</small></div><div class="next-body"><span class="eyebrow">${daysFrom(dayOf(next))===0?'Today':`Next · ${whenLabel(dayOf(next)).split(' · ').at(-1)}`}</span><h3>${esc(next.title)}</h3>${next.time||next.place?`<p class="next-meta">${[next.time&&`${icon('clock')}${clockLabel(next.time)}`,next.place&&`${icon('pin')}${esc(next.place)}`].filter(Boolean).join('')}</p>`:''}${next.reading?`<p class="next-meta">${icon('book')}Reading: ${richText(next.reading)}</p>`:''}<p class="next-count">${esc(counts(next)||'No notes yet')}</p><div class="next-actions"><button class="primary small" data-action="switch-topic" data-topic="${next.id}">Open</button><button class="secondary small" data-action="add-to-calendar" data-topic="${next.id}">${icon('calendar')}Add to calendar</button><button class="icon-button" data-action="edit-gathering" data-topic="${next.id}" aria-label="Edit gathering">${icon('edit')}</button></div></div></article>`
   :`<div class="empty-state">${icon('calendar')}<p>Nothing planned yet.</p><button class="primary" data-action="new-gathering">${icon('plus')}Plan a gathering</button></div>`;
  if(upcoming.length>1)body+=`<section class="plan-section"><h2>Later</h2>${grouped(upcoming.slice(1))}</section>`;
  body+=`<section class="plan-section"><h2>Topic ideas</h2><p class="small-text">Things to come back to. Schedule one when you’re ready.</p>${ideas.map(t=>`<div class="idea"><span>${esc(t.title)}</span><button class="text-button" data-action="schedule-idea" data-theme="${t.id}">${icon('calendar')}Schedule</button><button class="icon-button" data-action="delete-idea" data-theme="${t.id}" aria-label="Remove ${esc(t.title)}">${icon('close')}</button></div>`).join('')}<form id="idea-form" class="inline-form"><input class="plain-input" name="title" maxlength="160" required placeholder="A topic for another week" aria-label="New topic idea"><button class="secondary" type="submit">Add</button></form></section>`;
 }else if(planTab==='past'){
  const q=pastQuery.trim().toLowerCase(),found=q?past.filter(t=>`${t.title} ${t.reading||''} ${t.place||''}`.toLowerCase().includes(q)):past;
  body=past.length?`<label class="search">${icon('search')}<input type="search" id="past-search" placeholder="Search past gatherings" value="${esc(pastQuery)}" aria-label="Search past gatherings"></label>${grouped(found)||'<p class="empty-line">No gatherings match.</p>'}`:`<div class="empty-state">${icon('book')}<p>No past gatherings yet.</p><p class="small-text">They’ll appear here after their date.</p></div>`;
 }else{
  if(!planMonth){const d=parseDay(dayOf(topic()));planMonth=new Date(d.getFullYear(),d.getMonth(),1);}
  const y=planMonth.getFullYear(),m=planMonth.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate(),week=[...Array(7)].map((_,i)=>new Intl.DateTimeFormat(undefined,{weekday:'narrow'}).format(new Date(2024,0,1+i)));
  const by=new Map();for(const t of topics()){const d=dayOf(t);if(!by.has(d))by.set(d,[]);by.get(d).push(t);}
  planDay=planDay||today;
  const cell=d=>{const s=localDay(new Date(y,m,d)),list=by.get(s)||[];return `<button class="day ${s===today?'today':''} ${list.length?(s<today?'past':'planned'):''} ${s===planDay?'selected':''}" data-action="plan-day" data-day="${s}" aria-pressed="${s===planDay}" aria-label="${fmt(s,{weekday:'long',day:'numeric',month:'long'})}${list.length?': '+esc(list.map(t=>t.title).join(', ')):''}">${d}</button>`;};
  const onDay=by.get(planDay)||[];
  body=`<div class="calendar" id="calendar"><div class="cal-head"><button class="icon-button" data-action="plan-month" data-step="-1" aria-label="Previous month">${icon('left')}</button><h3>${new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(planMonth)}</h3><button class="icon-button" data-action="plan-month" data-step="1" aria-label="Next month">${icon('right')}</button></div><div class="cal-grid">${week.map(w=>`<span class="weekday">${w}</span>`).join('')}${'<span></span>'.repeat(first)}${[...Array(days)].map((_,i)=>cell(i+1)).join('')}</div></div>
   <section class="plan-section"><h2>${esc(fmt(planDay,{weekday:'long',day:'numeric',month:'long'}))}</h2>${onDay.map(gatheringRow).join('')||`<button class="ask-row" data-action="new-gathering" data-day="${planDay}">${icon('plus')}Plan a gathering on this day</button>`}</section>`;
 }
 el.innerHTML=`<header class="plan-head"><button class="icon-button" data-action="close-plan" aria-label="Back to the notebook">${icon('left')}</button><h1>Plan</h1><button class="primary small" data-action="new-gathering">${icon('plus')}New</button></header>
  <div class="plan-tabs segmented" role="tablist">${tabs.map(([id,l])=>`<button role="tab" data-action="plan-tab" data-tab="${id}" aria-pressed="${planTab===id}" aria-selected="${planTab===id}">${l}${id==='past'&&past.length?` <span class="count">${past.length}</span>`:''}</button>`).join('')}</div><div class="plan-body">${body}</div>`;
 if($('#calendar'))flick($('#calendar'),{onNext:()=>{planMonth=new Date(planMonth.getFullYear(),planMonth.getMonth()+1,1);renderPlan()},onPrev:()=>{planMonth=new Date(planMonth.getFullYear(),planMonth.getMonth()-1,1);renderPlan()}});
 const search=$('#past-search');if(search)search.oninput=()=>{pastQuery=search.value;const pos=search.selectionStart;renderPlan();const s=$('#past-search');s.focus();s.setSelectionRange(pos,pos);};
 if($('#idea-form'))formHandler($('#idea-form'),async data=>{await command({type:'save-theme',title:data.get('title')});toast('Added to topic ideas');});
}
// New gatherings default to a week from today.
function nextWeekDay(){const d=parseDay(localDay());d.setDate(d.getDate()+7);return localDay(d);}
// New or existing gathering: title, date, and the optional time, place and reading.
function openGatheringForm({id=null,day,title='',themeId=null}={}){
 const t=id?topics().find(x=>x.id===id):null,ideas=id?[]:state.themes.filter(x=>x.status==='suggested');let pickedTheme=themeId;
 day=day||(t?dayOf(t):nextWeekDay());
 openSheet(t?'Edit gathering':'New gathering',`<form id="gathering-form">
  <label class="field"><span>Title</span><input name="title" required maxlength="100" value="${esc(t?t.title:title)}" placeholder="e.g. Hope in hard seasons"></label>
  ${ideas.length&&!themeId?`<div class="field-label">From your topic ideas</div><div class="chip-row" id="idea-pick" aria-label="From your topic ideas">${ideas.map(x=>`<button type="button" class="chip" data-theme="${x.id}" aria-pressed="false">${esc(trunc(x.title,40))}</button>`).join('')}</div>`:''}
  <div class="field-row"><label class="field"><span>Date</span><input name="date" type="date" required value="${day}"></label><label class="field"><span>Time <span class="optional">Optional</span></span><input name="time" type="time" value="${esc(t?.time||'')}"></label></div>
  <label class="field"><span>Place <span class="optional">Optional</span></span><input name="place" maxlength="80" value="${esc(t?.place||'')}" placeholder="e.g. Leah’s house"></label>
  <label class="field"><span>Reading <span class="optional">Optional</span></span><input name="reading" id="reading-input" maxlength="120" value="${esc(t?.reading||'')}" placeholder="e.g. Romans 12"></label><div class="book-suggest" id="reading-suggest"></div><div class="verse-preview" id="reading-preview"></div>
  ${t?'':`<label class="field"><span>Repeat</span><select name="weeks"><option value="1">Just once</option><option value="4">Every week, for 4 weeks</option><option value="8">Every week, for 8 weeks</option><option value="12">Every week, for 12 weeks</option></select></label>`}
  ${t?`<button type="button" class="text-button danger" data-action="cancel-gathering" data-topic="${t.id}">${icon('trash')}Cancel this gathering</button>`:''}
 </form>`,'gathering',{action:`<button type="submit" form="gathering-form" class="primary small">${t?'Save':'Add'}</button>`});
 verseAssist($('#reading-input'),$('#reading-preview'),$('#reading-suggest'));
 $('#idea-pick')?.addEventListener('click',e=>{const b=e.target.closest('[data-theme]');if(!b)return;pickedTheme=pickedTheme===b.dataset.theme?null:b.dataset.theme;$$('#idea-pick [data-theme]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.theme===pickedTheme));if(pickedTheme)$('#gathering-form [name=title]').value=state.themes.find(x=>x.id===pickedTheme).title;});
 formHandler($('#gathering-form'),async data=>{const fields={title:String(data.get('title')),date:data.get('date'),time:data.get('time')||'',place:String(data.get('place')||''),reading:String(data.get('reading')||'')};
  if(t){await command({type:'update-topic',topicId:t.id,...fields});closeSheet();toast('Saved');return;}
  if(pickedTheme){await command({type:'schedule-theme',themeId:pickedTheme,date:fields.date});await command({type:'update-topic',topicId:state.topics.at(-1).id,...fields});}
  else await command({type:'create-topic',...fields,weeks:+data.get('weeks')||1});
  const weeks=+data.get('weeks')||1,created=state.topics.filter(x=>!x.deleted).at(-weeks);closeSheet();toast(weeks>1?`Planned ${weeks} gatherings`:`Planned for ${relativeDay(fields.date)}`);
  if(view==='plan'){planTab='upcoming';renderPlan();}else if(created)switchTopic(created.id);});
}
// A calendar file for the gathering, so it lands in people's own calendars.
function addToCalendar(t){const d=dayOf(t).replaceAll('-',''),e=s=>String(s).replace(/[\\,;]/g,m=>'\\'+m).replace(/\n/g,'\\n'),stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Chapter//EN','BEGIN:VEVENT',`UID:${t.id}@chapter`,`DTSTAMP:${stamp}`,t.time?`DTSTART:${d}T${t.time.replace(':','')}00`:`DTSTART;VALUE=DATE:${d}`,t.time?'DURATION:PT2H':'DURATION:P1D',`SUMMARY:${e(`${t.title} · ${state.name}`)}`,...(t.place?[`LOCATION:${e(t.place)}`]:[]),`DESCRIPTION:${e([t.reading&&`Reading: ${t.reading}`,`Notebook: ${shareUrl()}`].filter(Boolean).join('\n'))}`,'END:VEVENT','END:VCALENDAR'];
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar'})),a=document.createElement('a');a.href=url;a.download=`${t.title.replace(/[^\w]+/g,'-').toLowerCase()}.ics`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function switchTopic(id){topicId=id;selectedMember=null;storage.set(`chapter.topic.${room}`,id);if(view==='plan'){history.back();}renderCouncil.key='';render();$('#notebook-scroll').scrollTop=0;}

function openPeople(){openSheet(`People <span class="count">${state.members.length}</span>`,`<div class="people">${tableOrder().map(m=>`<button class="person" data-action="${m.id===identity.id?'profile':'focus-member'}" data-member="${m.id}">${avatarSvg(m.persona,40)}<span><b>${esc(nameOf(m.id))}</b><small>${PERSONA_NAMES[m.persona]}${m.sample?' · sample':''}</small></span><span class="person-action">${m.id===identity.id?'Edit':'Their notes'}</span></button>`).join('')}</div><div class="actions"><button class="secondary" data-action="share">${icon('invite')}Invite</button></div>`,'people');}
function figurePicker(selected){return `<div class="figure-picker" role="radiogroup" aria-label="Your figure">${PERSONAS.map(p=>`<button type="button" class="figure-option ${p===selected?'active':''}" role="radio" aria-checked="${p===selected}" data-persona="${p}">${figureSvg(p)}<span>${PERSONA_NAMES[p].split(' ').at(-1)}</span></button>`).join('')}</div>`;}
function bindPicker(onPick){$$('[data-persona]',sheet).forEach(b=>b.onclick=()=>{$$('[data-persona]',sheet).forEach(el=>{el.classList.toggle('active',el===b);el.setAttribute('aria-checked',el===b)});onPick(b.dataset.persona);});}
function openProfile(){const me=member(identity.id);let persona=me.persona;openSheet('You',`<form id="profile-form"><label class="field"><span>Name</span><input name="name" required maxlength="30" value="${esc(me.name)}" autocomplete="given-name"></label><div class="field-label">Figure</div>${figurePicker(persona)}</form>`,'profile',{action:'<button type="submit" form="profile-form" class="primary small">Save</button>'});
 bindPicker(p=>persona=p);formHandler($('#profile-form'),async data=>{await command({type:'profile',name:data.get('name'),persona});Object.assign(identity,{name:String(data.get('name')).trim(),persona});storage.set('chapter.identity',identity);closeSheet();renderCouncil.key='';render();gesture(identity.id,'nod');});}
// First visit: a name and a figure, then you're in.
function openWelcome(){const existing=state.members.find(m=>m.id===identity.id),used=p=>state.members.filter(m=>m.persona===p).length;let persona=existing?.persona||[...PERSONAS].sort((a,b)=>used(a)-used(b))[0];
 openSheet('Welcome',`<form id="welcome-form"><p class="sheet-intro">You’re joining <b>${esc(state.name)}</b>, a shared notebook for your group. Choose a name and a figure.</p><label class="field"><span>Your name</span><input name="name" required maxlength="30" value="${esc(existing&&existing.name!=='You'?existing.name:identity.name&&identity.name!=='You'?identity.name:'')}" autocomplete="given-name" placeholder="e.g. Anna"></label><div class="field-label">Your figure</div>${figurePicker(persona)}<div class="actions"><button class="primary wide" type="submit">Join</button></div></form>`,'welcome',{closable:false});
 bindPicker(p=>persona=p);formHandler($('#welcome-form'),async data=>{const name=String(data.get('name')).trim();await command(existing?{type:'profile',name,persona}:{type:'join',name,persona});Object.assign(identity,{name,persona});storage.set('chapter.identity',identity);joined=true;closeSheet();if(!socket)connect();renderCouncil.key='';render();gesture(identity.id,'nod');});}
function shareUrl(){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',room);return url.href}
const qr=text=>renderSVG(text,{blackColor:'#293d35',whiteColor:'#fffdf7',border:2});
// Invite. On a computer the QR comes first (someone scans the screen with their phone); on
// a phone, sharing the link comes first and the QR is there for someone sitting nearby.
// On a dev machine served with dev:phone, links point at the network address.
function openShare(){const local=['127.0.0.1','localhost'].includes(location.hostname),addresses=typeof __NETWORK_ADDRESSES__!=='undefined'?__NETWORK_ADDRESSES__:[];
 const phoneUrl=local&&addresses.length?`http://${addresses[0]}:${location.port}/?room=${room}`:'',link=phoneUrl||shareUrl(),canQr=!local||phoneUrl;
 const code=`<div class="qr">${qr(link)}</div><p class="small-text center">${phoneUrl?'Scan with a phone on the same Wi‑Fi or hotspot.':'Scan with a phone camera to join.'}</p>`;
 const shareButtons=`${navigator.share?`<button class="primary wide" data-action="native-share" data-link="${esc(link)}">${icon('share')}Share link</button>`:''}<button class="${navigator.share?'secondary':'primary'} wide" data-action="copy-link" data-link="${esc(link)}">${icon('copy')}Copy link</button>`;
 openSheet('Invite people',touch?`${shareButtons}${canQr?`<details class="qr-details"><summary>Show a code for someone nearby</summary>${code}</details>`:''}<p class="small-text">Anyone with the link can read and join.</p>`
  :`${canQr?code:''}${shareButtons}<p class="small-text">Anyone with the link can read and join.</p>`
  +(local&&!phoneUrl?'<p class="small-text dev-note">This preview runs only on this computer. To open it on a phone on the same Wi‑Fi or hotspot, restart it with <code>npm run dev:phone</code>.</p>':''),'share')}
// Copy that also works where the Clipboard API doesn't (plain http on a phone).
async function copyText(text){try{await navigator.clipboard.writeText(text);return true;}catch{const t=document.createElement('textarea');t.value=text;t.setAttribute('readonly','');t.style.cssText='position:fixed;opacity:0';document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy');}catch{}t.remove();return ok;}}
function openCircleMenu(){openSheet(esc(state.name),`<div class="menu-list"><button data-action="profile">${avatarSvg(member(identity.id).persona,24)}Your name and figure</button><button data-action="people">${icon('people')}People · ${state.members.length}</button><button data-action="versions">${icon('book')}Bible version · ${VERSIONS[preferredVersion()].short}</button><button data-action="rename-circle">${icon('edit')}Rename circle</button><button data-action="export">${icon('export')}Export notebook</button><button data-action="new-circle">${icon('plus')}Start a new circle</button></div>`,'menu');}
function openRenameCircle(){openSheet('Rename circle',`<form id="circle-form"><label class="field"><span>Circle name</span><input name="name" required maxlength="60" value="${esc(state.name)}"></label></form>`,'rename',{action:'<button type="submit" form="circle-form" class="primary small">Save</button>'});formHandler($('#circle-form'),async data=>{await command({type:'rename-circle',name:data.get('name')});closeSheet();});}
function exportNotebook(){const data=JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`chapter-${room}-${localDay()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Exported');}
function focusMember(id){selectedMember=selectedMember===id?null:id;renderCouncil.key='';render();}
async function deleteNote(noteId){const saved=topicId;await command({type:'delete-note',topicId,noteId});if(sheet.open)closeSheet();toast('Deleted',{label:'Undo',run:async()=>{try{await command({type:'restore-note',topicId:saved,noteId})}catch(error){toast(error.message)}}});}
async function moveNote(noteId,beforeId,placement={}){await command({type:'move-note',topicId,noteId,beforeId,...placement});}
function moveContext(id){const el=$(`#notes .note[data-note="${CSS.escape(id)}"]`),count=+$('#notes').dataset.columns||1,column=+(el?.dataset.column||0);
 const list=orderedNotes().filter(n=>count===1||+$(`#notes .note[data-note="${CSS.escape(n.id)}"]`).dataset.column===column);return {el,count,column,list};}
function moveActions(id){const {count,column,list}=moveContext(id),i=list.findIndex(n=>n.id===id);return `<button data-action="move-note" data-note="${id}" data-step="-1" ${i<=0?'disabled':''}>${icon('up')}Move up</button><button data-action="move-note" data-note="${id}" data-step="1" ${i===list.length-1?'disabled':''}>${icon('down')}Move down</button>${count>1?`<button data-action="move-column" data-note="${id}" data-step="-1" ${column===0?'disabled':''}>${icon('left')}Move left</button><button data-action="move-column" data-note="${id}" data-step="1" ${column===count-1?'disabled':''}>${icon('right')}Move right</button>`:''}`;}
function focusNote(id){const card=$(`#notes .note[data-note="${CSS.escape(id)}"]`);card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'});}
async function moveBy(id,step){const {count,column,list}=moveContext(id),from=list.findIndex(n=>n.id===id),to=from+step;if(from<0||to<0||to>=list.length||selectedMember)return;
 const remaining=list.filter(n=>n.id!==id),placement=count>1?{...currentPlacement(),column:column/(count-1)}:{};
 await moveNote(id,remaining[to]?.id??null,placement);tipSeen();focusNote(id);toast(`Moved ${step<0?'up':'down'}`);
}
async function moveAcross(id,step){if(selectedMember)return;const {count,column}=moveContext(id),to=column+step;if(count<2||to<0||to>=count)return;
 const next=orderedNotes().find(n=>+$(`#notes .note[data-note="${CSS.escape(n.id)}"]`).dataset.column===to);
 await moveNote(id,next?.id??null,{...currentPlacement(),column:to/(count-1)});tipSeen();focusNote(id);toast(`Moved to column ${to+1}`);
}

document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-action]');
 if(!button){const card=e.target.closest('article[data-note]');if(card&&joined)openNote(card.dataset.note);return}
 const action=button.dataset.action,d=button.dataset;
 if(!joined){openWelcome();return;}
 if(button.hasAttribute('data-tray-action'))closeTray();
 try{switch(action){
  case 'compose':openComposer();break;case 'compose-question':openComposer('question');break;
  case 'compose-kind':{const f=$('#compose-form'),draft={body:$('.compose-text',f)?.value,questionId:openComposer.questionId?.()};if(drawing)draft.drawing=drawing.strokes;openComposer(d.kind,draft);break;}
  case 'answer-question':openComposer('thought',{questionId:d.note});break;
  case 'close-sheet':closeSheet();break;
  case 'question-mode':questionMode=d.mode;storage.set('chapter.questions',questionMode);renderQuestions();break;
  case 'question-step':{const tr=$('#question-track');tr?.scrollBy({left:tr.clientWidth*+d.step,behavior:'smooth'});break;}
  case 'move-note':closeSheet();await moveBy(d.note,+d.step);break;
  case 'move-column':closeSheet();await moveAcross(d.note,+d.step);break;
  case 'react':e.stopPropagation();if(d.close)closeSheet();await react(d.note,d.reaction);break;
  case 'open-reply':e.stopPropagation();tipSeen();openNote(d.note,{reply:true});break;
  case 'open-note':e.stopPropagation();openNote(d.note);break;
  case 'note-menu':e.stopPropagation();openNoteMenu(d.note);break;
  case 'open-verse':e.stopPropagation();openPassage(d.ref);break;
  case 'passage-version':openPassage(d.ref,d.version);break;
  case 'versions':openVersions();break;
  case 'set-version':setPreferredVersion(d.version);storage.set('chapter.bible',d.version);closeSheet();render();toast(`Showing the ${VERSIONS[d.version].short}`);break;
  case 'detail-step':step(+d.step);break;
  case 'save-idea':{tipSeen();const n=noteById(d.note);await command({type:'save-theme',topicId,noteId:n.id,title:(textOf(n)||'A sketch to revisit').slice(0,160)});if(d.close)closeSheet();toast('Saved to topic ideas in Plan');break;}
  case 'copy-note':{const n=noteById(d.note);toast(await copyText(textOf(n))?'Copied':'Couldn’t copy');closeSheet();break;}
  case 'edit-note':{const n=noteById(d.note);openSheet('Edit',`<form id="edit-form"><textarea name="body" class="compose-text" maxlength="4000" ${['thought','question'].includes(n.kind)?'required':''} aria-label="Text">${esc(n.body)}</textarea><div class="book-suggest" id="edit-suggest"></div><div class="verse-preview" id="edit-preview"></div></form>`,'edit',{action:'<button type="submit" form="edit-form" class="primary small">Save</button>'});verseAssist($('#edit-form textarea'),$('#edit-preview'),$('#edit-suggest'));formHandler($('#edit-form'),async data=>{await command({type:'edit-note',topicId,noteId:n.id,revision:n.revision,body:data.get('body')});openNote(n.id)});break;}
  case 'delete-note':tipSeen();await deleteNote(d.note);break;
  case 'dismiss-tip':tipSeen();break;
  case 'new-notes':{const newest=orderedNotes().find(n=>newNoteIds.has(n.id)),card=newest&&$(`#notes .note[data-note="${CSS.escape(newest.id)}"]`),scroll=$('#notebook-scroll');
   clearNewNotice();if(card){card.focus({preventScroll:true});scroll.scrollTo({top:scroll.scrollTop+card.getBoundingClientRect().top-scroll.getBoundingClientRect().top-56,behavior:reduceMotion?'instant':'smooth'});}break;}
  case 'to-top':$('#notebook-scroll').scrollTo({top:0,behavior:'smooth'});break;
  case 'draw-color':drawing?.setColor(d.color);$$('.color-choice').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',b===button)});break;
  case 'draw-width':{const thick=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',thick);drawing?.setWidth(thick?5:2.5);break;}
  case 'draw-undo':drawing?.undo();break;case 'draw-clear':drawing?.clear();break;
  case 'plan':if(sheet.open)closeSheet();showPlan();break;
  case 'close-plan':history.back();break;
  case 'plan-tab':planTab=d.tab;renderPlan();$('#plan-view').scrollTop=0;break;
  case 'plan-month':planMonth=new Date(planMonth.getFullYear(),planMonth.getMonth()+ +d.step,1);renderPlan();break;
  case 'plan-day':planDay=d.day;renderPlan();break;
  case 'hop':{const sorted=byDate(),to=sorted[sorted.indexOf(topic())+ +d.step];if(to)switchTopic(to.id);break;}
  case 'new-gathering':openGatheringForm({day:d.day});break;
  case 'gathering-menu':openGatheringForm({id:topicId});break;
  case 'edit-gathering':openGatheringForm({id:d.topic});break;
  case 'cancel-gathering':{const id=d.topic,was=topicId===id;await command({type:'delete-topic',topicId:id});closeSheet();if(was){topicId=defaultTopic().id;render();}if(view==='plan')renderPlan();toast('Gathering cancelled',{label:'Undo',run:async()=>{try{await command({type:'restore-topic',topicId:id});if(view==='plan')renderPlan();}catch(error){toast(error.message)}}});break;}
  case 'add-to-calendar':addToCalendar(topics().find(t=>t.id===d.topic));break;
  case 'schedule-idea':{const t=state.themes.find(t=>t.id===d.theme);openGatheringForm({themeId:t.id,title:t.title});break;}
  case 'delete-idea':await command({type:'delete-theme',themeId:d.theme});break;
  case 'switch-topic':if(sheet.open)closeSheet();switchTopic(d.topic);break;
  case 'people':openPeople();break;case 'profile':openProfile();break;case 'share':openShare();break;case 'circle-menu':openCircleMenu();break;case 'export':exportNotebook();closeSheet();break;case 'rename-circle':openRenameCircle();break;
  case 'copy-link':if(await copyText(d.link))button.innerHTML=`${icon('check')}Copied`;else toast('Couldn’t copy. Long-press the address bar to copy the link.');break;
  case 'native-share':try{await navigator.share({title:state.name,text:`Join ${state.name} on Chapter`,url:d.link});}catch{}break;
  case 'new-circle':location.href=`${location.pathname}?room=${uuid().replaceAll('-','').slice(0,16)}`;break;
  case 'focus-member':if(sheet.open)closeSheet();focusMember(d.member);break;case 'clear-member':selectedMember=null;renderCouncil.key='';render();break;
 }}catch(error){if(sheet.open&&$('#sheet-error'))$('#sheet-error').textContent=error.message;else toast(error.message)}
});
document.addEventListener('keydown',e=>{if(joined&&e.altKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&e.target.matches('#notes .note')){e.preventDefault();(e.key==='ArrowLeft'||e.key==='ArrowRight'?moveAcross(e.target.dataset.note,e.key==='ArrowLeft'?-1:1):moveBy(e.target.dataset.note,e.key==='ArrowUp'?-1:1)).catch(err=>toast(err.message));return;}if((e.key==='Enter'||e.key===' ')&&e.target.matches('article[data-note]')){e.preventDefault();openNote(e.target.dataset.note)}if(sheetKind==='note'&&!e.target.matches('textarea,input')&&(e.key==='ArrowRight'||e.key==='ArrowLeft'))step(e.key==='ArrowRight'?1:-1);});
window.addEventListener('online',()=>{if(joined&&socket?.readyState!==WebSocket.OPEN)connect()});
async function start(){try{const response=await fetch(`/api/rooms/${room}`);if(!response.ok)throw new Error('The notebook couldn’t be opened.');state=await response.json();
 const me=state.members.find(m=>m.id===identity.id);topicId=topics().some(t=>t.id===topicId)?topicId:defaultTopic().id;renderShell();if(location.hash==='#plan')showPlan(false);
 // Returning members go straight in; newcomers (and anyone still called "You") choose a name first.
 if(me&&me.name!=='You'){joined=true;await command({type:'join',name:me.name,persona:me.persona});connect();}else openWelcome();
}catch(error){app.innerHTML=`<div class="loading">Couldn’t open the notebook.<span>${esc(error.message)}</span><button class="secondary" style="margin-top:20px" id="retry">Try again</button></div>`;$('#retry').onclick=start;}}
start();
