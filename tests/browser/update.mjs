// Opening Chapter in the seconds when it is being updated: pnpm run test:update
//
// The page can be newer than the files it asks for, and a page that is open can be older. The server
// then answers with the front page instead of the file. First `pnpm run build`.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appears, browser, report } from './chrome.mjs';
import { serve } from './serve.mjs';

const disk = mkdtempSync(join(tmpdir(), 'chapter-update-'));
const { is, end } = report('Updates');
const [site, chrome] = await Promise.all([serve({ disk }), browser()]);
const frontPage = { status: 200, contentType: 'text/html', body: '<!doctype html><title>Chapter</title>' };

// A phone for which these files are missing so many times. `visits` counts how often the page was opened.
async function phone(files, times, kept) {
  const page = await chrome.device('phone', kept);
  let asked = 0;
  page.visits = 0;
  page.on('request', (request) => request.isNavigationRequest() && page.visits++);
  await page.route(`**/assets/${files}`, (r) => (asked++ < times ? r.fulfill(frontPage) : r.continue()));
  return page;
}
const styled = (page) =>
  page
    .waitForFunction(() => getComputedStyle(document.body).fontFamily.includes('DM Sans'))
    .then(
      () => true,
      () => false,
    );

const cases = {
  async 'the page tries again until its script is there'() {
    const page = await phone('index-*.js', 2);
    await page.goto(site.url);
    return (await appears(page.locator('.welcome .arch'))) && page.visits === 3;
  },
  async 'until then only who is new reads the front page'() {
    const waiting = async (address, kept) => {
      const page = await phone('index-*.js', Infinity, kept);
      await page.goto(site.url + address);
      return page.locator('#app').innerText();
    };
    const [stranger, invited, member] = await Promise.all([
      waiting(''),
      waiting('?room=ours'),
      waiting('', { 'chapter.circles': [{ room: 'ours', name: 'Ours' }] }),
    ]);
    return /Take notes together/.test(stranger) && !invited && !member;
  },
  async 'and until it has its styles'() {
    const page = await phone('index-*.css', 1);
    await page.goto(site.url + '?example');
    return (await styled(page)) && (await appears(page.locator('.room .note'))) && page.visits === 2;
  },
  async 'after a while it says so, and stops trying'() {
    const page = await phone('index-*.js', Infinity);
    page.setDefaultTimeout(25_000);
    await page.goto(site.url);
    const says = await appears(page.getByText('Chapter is being updated'));
    const visits = page.visits;
    await page.waitForTimeout(2000);
    return says && visits === 10 && page.visits === visits;
  },
  async 'a part that is opened later renews the page once, in the same place'() {
    const page = await phone('Library-*.js', 1);
    await page.goto(site.url + '?example');
    await page.locator('.room .note').first().waitFor();
    await page.locator('.dock').getByText('Library').click();
    // Only its heading: without a graphics card, as in CI, drawing the books takes many seconds.
    return (await appears(page.getByRole('heading', { name: 'Library' }))) && page.visits === 2;
  },
  async 'without a connection an open page stays, and its notes too'() {
    const page = await phone('nothing', 0);
    await page.goto(site.url + '?example');
    await page.locator('.room .note').first().waitFor();
    await page.context().setOffline(true);
    await page.locator('.dock').getByText('Library').click();
    await page.getByText('Back to the notes').click();
    return (await appears(page.locator('.room .note'))) && page.visits === 1;
  },
};

const results = Object.entries(cases).map(([name, run]) => [name, run().catch((error) => error)]);
for (const [name, result] of results) {
  const right = await result;
  is(name, right === true, right?.stack);
}
await chrome.close();
await site.stop();
rmSync(disk, { recursive: true, force: true });
end();
