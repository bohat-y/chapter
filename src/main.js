import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import './styles/index.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { circle, room, storage, example, home, forget, bringing } from './circle.svelte.js';
import { setPreferredVersion } from './bible.js';
import { lowpoly, wantsLow } from './lowpoly.svelte.js';
import { oneSeat } from './handover.js';
import { identity } from './session.js';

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

async function boot() {
  const drawn = wantsLow() ? Promise.race([lowpoly.load(), new Promise((r) => setTimeout(r, 1500))]) : null;
  try {
    if (storage.get('chapter.was') && !bringing) await oneSeat();
    if (home)
      forget('demo'); // the open group of the first version is gone
    else if (example) await circle.tryExample();
    else await circle.open();
  } catch (error) {
    if (/does not exist/.test(error.message)) forget(room);
    target.replaceChildren();
    const box = Object.assign(document.createElement('div'), { className: 'opening' });
    box.append(
      Object.assign(document.createElement('h1'), { textContent: 'This notebook didn’t open' }),
      Object.assign(document.createElement('p'), { textContent: error.message }),
      Object.assign(document.createElement('button'), {
        className: 'btn primary',
        textContent: 'Try again',
        onclick: () => location.reload(),
      }),
      Object.assign(document.createElement('a'), {
        className: 'btn ghost',
        textContent: 'Go to the start',
        href: location.pathname,
      }),
    );
    target.append(box);
    return;
  }
  await drawn; // so nobody changes from ink to low poly in front of you
  target.replaceChildren();
  mount(App, { target });
}
boot();
// A code from another device, opened where Chapter is open already.
const atCode = () => /^#me(-|$)/.test(location.hash);
addEventListener('hashchange', () => atCode() && location.reload());
// And Back out of there: to the browser the page before it is the same page, so it would leave the screen as it is.
addEventListener('popstate', () => {
  if (bringing && !atCode() && (home || (new URLSearchParams(location.search).get('room') ?? '') !== circle.room))
    location.reload();
});
// You became somebody else in another tab.
addEventListener('storage', (e) => {
  if (e.key === 'chapter.identity' && e.newValue && storage.get(e.key)?.id !== identity.id) location.reload();
});
