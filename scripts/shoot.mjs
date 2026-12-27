// Visual check: node scripts/shoot.mjs [url] [outDir]
// Needs a Playwright install; set PLAYWRIGHT_PATH to its package directory if it isn't resolvable.
const { chromium } = await import(
  process.env.PLAYWRIGHT_PATH ? `${process.env.PLAYWRIGHT_PATH}/index.mjs` : 'playwright'
);
const url = process.argv[2] || 'http://127.0.0.1:4174/';
const out = process.argv[3] || 'screenshots';
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
// One fixed identity, so repeated runs don't keep adding members to the room.
const identity = JSON.stringify({
  id: 'shoot-0000-identity',
  token: 'shoot-token-'.padEnd(72, '0'),
  name: 'You',
  persona: 'lewis',
});
const seed = (page) =>
  page.addInitScript((v) => {
    try {
      localStorage.setItem('chapter.identity', v);
    } catch {}
  }, identity);
const views = [
  ['mobile', 390, 844, 3],
  ['desktop', 1440, 1000, 1],
];
for (const [name, width, height, scale] of views) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await seed(page);
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}.png` });
  // SHOOT_CLIPS="x,y,w,h;…" saves close-ups of the desktop view at 3× for inspecting the models.
  if (name === 'desktop' && process.env.SHOOT_CLIPS) {
    const zoom = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 3 });
    await seed(zoom);
    await zoom.goto(url, { waitUntil: 'networkidle' });
    await zoom.waitForTimeout(2500);
    for (const [i, clip] of process.env.SHOOT_CLIPS.split(';').entries()) {
      const [x, y, w, h] = clip.split(',').map(Number);
      await zoom.screenshot({ path: `${out}/zoom-${i}.png`, clip: { x, y, width: w, height: h } });
    }
    await zoom.close();
  }
  if (process.env.SHOOT_SEAT) {
    await page.click('.seat >> nth=1');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${name}-selected.png` });
  }
  console.log(name, errors.length ? errors : 'no errors');
  await page.close();
}
await browser.close();
