import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import './style.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { circle, room, storage, identity, example, home, forget, remember, myCircles } from './circle.svelte.js';
import { setPreferredVersion } from '../bible.js';
import { lowpoly, wantsLow } from './lowpoly.svelte.js';

setPreferredVersion(storage.get('chapter.bible', 'web'));

// How much of the screen the phone's keyboard covers, for anything pinned to the bottom.
const vv = window.visualViewport;
function measure() {
  const covered = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  const root = document.documentElement.style;
  root.setProperty('--covered', (covered > 40 ? covered : 0) + 'px');
  root.setProperty('--visible', vv.height + 'px');
  root.setProperty('--shift', vv.offsetTop + 'px');
}
if (vv) {
  vv.addEventListener('resize', measure);
  vv.addEventListener('scroll', measure);
  measure();
}


const target = document.getElementById('app');

// People who already joined the open circle used to land in it from the bare address.
async function findOpenCircle() {
  if (!identity.name || storage.get('chapter.lookedForOpen') || myCircles().some((c) => c.room === room)) return;
  try {
    await circle.client.load();
    if (circle.me && circle.me.name !== 'You') remember(room, circle.data.name);
    storage.set('chapter.lookedForOpen', true);
  } catch {}
}

async function boot() {
  const drawn = wantsLow() ? Promise.race([lowpoly.load(), new Promise((r) => setTimeout(r, 1500))]) : null;
  try {
    if (home) await findOpenCircle();
    else if (example) await circle.tryExample();
    else await circle.open();
  } catch (error) {
    if (/does not exist/.test(error.message)) forget(room);
    target.replaceChildren();
    const box = Object.assign(document.createElement('div'), { className: 'opening' });
    box.append(
      Object.assign(document.createElement('h1'), { textContent: 'This notebook didn’t open' }),
      Object.assign(document.createElement('p'), { textContent: error.message }),
      Object.assign(document.createElement('button'), { className: 'btn primary', textContent: 'Try again', onclick: () => location.reload() }),
      Object.assign(document.createElement('a'), { className: 'btn ghost', textContent: 'Go to the start', href: location.pathname }),
    );
    target.append(box);
    return;
  }
  await drawn; // so nobody changes from ink to low poly in front of you
  target.replaceChildren();
  mount(App, { target });
}
boot();
