import './v2.css';
import { mount } from 'svelte';
import { writable, get } from 'svelte/store';
import App from './App.svelte';
import { roomClient } from '../room-client.js';
import { storage, room, identity } from '../session.js';

// v2 frontend — the redesigned Room (Now/Notes). Reuses the v1 data layer
// (room-client, session) and shared domain modules; the UI is all components.
const stateStore = writable(null);
const connectionStore = writable('offline');
const joinedStore = writable(false);
const gestureStore = writable(null); // { id, type, n } — a figure's nod/write, from live actions

const client = roomClient(room, identity, {
  onChange: (s) => stateStore.set(s),
  onConnection: (v) => connectionStore.set(v),
  onAction: (actor, action) => {
    if (action !== 'join') gestureStore.set({ id: actor, type: action === 'reaction' ? 'nod' : 'write', n: Math.random() });
  },
});

const actions = {
  command: (cmd) => client.command(cmd),
  memberRequest: (endpoint, fields) => client.memberRequest(endpoint, fields),
  async join(name, persona, image) {
    const existing = get(stateStore)?.members.find((m) => m.id === identity.id);
    const base = existing ? { type: 'profile', name, persona } : { type: 'join', name, persona };
    await client.command(image ? { ...base, image } : base);
    Object.assign(identity, { name, persona });
    storage.set('chapter.identity', identity);
    joinedStore.set(true);
    client.connect();
  },
};

const appEl = document.getElementById('app');
async function start() {
  try {
    await client.load();
    const me = get(stateStore)?.members.find((m) => m.id === identity.id);
    if (me && me.name !== 'You') {
      await client.command({ type: 'join', name: me.name, persona: me.persona });
      joinedStore.set(true);
      client.connect();
    }
    appEl.replaceChildren();
    mount(App, { target: appEl, props: { stateStore, connectionStore, joinedStore, gestureStore, identity, actions } });
  } catch (e) {
    appEl.innerHTML = `<div class="loading">Couldn’t open the notebook.<span>${e.message}</span></div>`;
  }
}
start();
