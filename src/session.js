// Keep existing browser identities and room preferences across frontend upgrades.
export const storage = {
  get(key, fallback = null) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

// getRandomValues also works on the plain HTTP LAN preview.
export const uuid = () =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16),
  );
const requested = new URL(location.href).searchParams.get('room') || '';
export let room = /^[a-z0-9-]{4,48}$/.test(requested) ? requested : ''; // none on the front door and in the example
// Move to another circle without leaving the page.
export const moveTo = (id) => (room = id);
export const identity = storage.get('chapter.identity') || {
  id: uuid(),
  token: uuid() + uuid(),
  name: '',
  persona: 'lewis',
};
storage.set('chapter.identity', identity);
