// Design check: seeds local circles with 1–6 participants and screenshots each.
// node scripts/participants.mjs [baseUrl] [outDir] [counts]   e.g. … http://127.0.0.1:4174 screenshots/participants 1,2,3,4,6
// Needs a Playwright install; set PLAYWRIGHT_PATH to its package directory if it isn't resolvable.
const { chromium } = await import(
  process.env.PLAYWRIGHT_PATH ? `${process.env.PLAYWRIGHT_PATH}/index.mjs` : 'playwright'
);
const base = process.argv[2] || 'http://127.0.0.1:4174';
const out = process.argv[3] || 'screenshots/participants';
const counts = (process.argv[4] || '1,2,3,4,6').split(',').map(Number);
const names = ['Anna', 'Mara', 'Jonah', 'Leah', 'Ruth', 'Eli'];
const personas = ['lewis', 'chesterton', 'augustine', 'peter', 'chesterton', 'augustine'];
const person = (n, i) => ({
  id: `design-check-${n}-${i}`,
  token: `design-check-token-${n}-${i}-`.padEnd(64, 'x'),
  name: names[i],
  persona: personas[i],
});
async function command(room, who, cmd) {
  const res = await fetch(`${base}/api/rooms/${room}/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ auth: { id: who.id, token: who.token }, command: cmd }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${room}: ${data.error}`);
  return data.state;
}
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
for (const n of counts) {
  const room = `design-check-v2-${n}`;
  const created = await fetch(`${base}/api/rooms/${room}`, { method: 'PUT' });
  if (!created.ok) throw new Error('Could not create design circle: ' + created.status);
  const people = Array.from({ length: n }, (_, i) => person(n, i));
  let state;
  for (const who of people) state = await command(room, who, { type: 'join', name: who.name, persona: who.persona });
  const topicId = state.topics[0].id;
  // A couple of notes so the paper isn't empty; only seeded once per room.
  if (!state.topics[0].notes.length) {
    await command(room, people[n > 1 ? 1 : 0], {
      type: 'add-note',
      topicId,
      kind: 'thought',
      body: 'Understanding is not the same as agreeing. There is room to listen before we decide.',
    });
    await command(room, people[n > 2 ? 2 : 0], {
      type: 'add-note',
      topicId,
      kind: 'question',
      body: 'When has disagreement drawn us closer?',
    });
    await command(room, people[0], {
      type: 'add-note',
      topicId,
      kind: 'thought',
      body: 'Romans 12:18 keeps coming back to me: as far as it depends on you.',
    });
  }
  for (const [view, width, height] of [
    ['mobile', 390, 844],
    ['desktop', 1440, 900],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: view === 'mobile' ? 2 : 1 });
    await page.addInitScript((v) => localStorage.setItem('chapter.identity', v), JSON.stringify(people[0]));
    await page.goto(`${base}/?room=${room}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `${out}/${n}-${view}.png` });
    await page.close();
  }
  console.log(`${n} participant${n > 1 ? 's' : ''}: done`);
}
await browser.close();
