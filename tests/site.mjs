// A visit to a finished site: pnpm run test:site staging|live|<address> [commit]
//
// With a commit it first waits until the site has that version. On the live site it only looks.
// Anywhere else it starts a group on a computer, joins it on a phone, and writes from both.
import { browser, inside, report } from './browser.mjs';

const SITES = {
  staging: 'https://chapter-staging.bohatyrr.workers.dev/',
  live: 'https://chapter-council.bohatyrr.workers.dev/',
};
const [where = 'staging', commit = ''] = process.argv.slice(2);
const url = SITES[where] ?? new URL('/', where).href,
  looksOnly = url === SITES.live;
const get = async (path) => {
  const r = await fetch(url + path, { signal: AbortSignal.timeout(15_000) });
  return { status: r.status, text: await r.text() };
};
const versionOf = async () =>
  (await get('').catch(() => ({ text: '' }))).text.match(/<meta name="version" content="([^"]*)"/)?.[1] ?? '';

let version = await versionOf();
if (commit) {
  console.log(`Waiting for ${commit.slice(0, 7)} at ${url}`);
  const isIt = () => {
    const its = version.split(' ')[1];
    return !!its && commit.startsWith(its);
  };
  // Around an update Cloudflare gives the old and the new one in turns, so it has to say so a few times.
  for (let seen = 0, until = Date.now() + 10 * 60_000; seen < 4 && Date.now() < until; version = await versionOf()) {
    seen = isIt() ? seen + 1 : 0;
    await new Promise((r) => setTimeout(r, seen ? 2000 : 5000));
  }
  if (!isIt()) {
    console.log(
      `It never came: the site still has "${version || 'an older version'}". Did the build at Cloudflare fail?`,
    );
    process.exit(1);
  }
}
console.log(
  `${url} has ${version || 'a version that does not say which'}. ${looksOnly ? 'Only looking.' : 'Looking and writing.'}`,
);

const { is, end } = report(where),
  chrome = await browser();
try {
  is('the server answers', JSON.parse((await get('api/health')).text).ok);
  is('the world map has its numbers', Array.isArray(JSON.parse((await get('api/world')).text).countries));
  for (const [path, title] of [
    ['privacy', 'Privacy'],
    ['terms', 'Terms'],
  ])
    is(`/${path} is there`, new RegExp(`<h1[^>]*>[^<]*${title}`).test((await get(path)).text));
  const phone = await chrome.device('phone');
  await phone.goto(url);
  is(
    'the front door opens',
    (await phone
      .locator('.welcome h1')
      .isVisible()
      .catch(() => false)) ||
      (await phone
        .locator('.welcome h1')
        .waitFor()
        .then(() => true)),
  );
  await phone.goto(`${url}?example`);
  await phone.locator('.room .note').first().waitFor();
  is('the example has its notes', (await phone.locator('.room .note').count()) > 2);

  if (!looksOnly) {
    const computer = await chrome.device('computer');
    await computer.goto(`${url}?start`);
    await computer.locator('#circle-name').fill('Robot check');
    await computer.locator('#your-name').fill('Robot');
    await computer.getByRole('button', { name: 'Start the group' }).click();
    await inside(computer);
    const room = new URL(computer.url()).searchParams.get('room');
    is('a new group starts', !!room);
    // Nobody lives there: off the world map, which counts real groups.
    const hidden = await computer.evaluate((room) => {
      const { id, token } = JSON.parse(localStorage.getItem('chapter.identity'));
      return fetch(`/api/rooms/${room}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth: { id, token }, command: { type: 'world-map', shown: false } }),
      }).then((r) => r.ok);
    }, room);
    is('it stays off the world map', hidden);

    await phone.goto(`${url}?room=${room}`);
    await phone.locator('#your-name').fill('Second robot');
    await phone.getByRole('button', { name: 'Knock' }).click();
    await inside(phone);
    is('somebody else can join by the link', true);
    const write = async (page, text) => {
      const open = page.locator('dialog[open] button[aria-label="Close"]'); // the invitation, right after starting
      if (await open.count()) await open.first().click();
      await page.getByRole('button', { name: 'Write a note' }).first().click();
      await page.locator('.writer textarea').fill(text);
      await page.locator('.writer').getByRole('button', { name: 'Add', exact: true }).click();
    };
    const arrives = (page, text) =>
      page
        .locator('.note', { hasText: text })
        .first()
        .waitFor()
        .then(
          () => true,
          () => false,
        );
    await write(computer, 'Written on the computer');
    is('a note from the computer is on the phone', await arrives(phone, 'Written on the computer'));
    await write(phone, 'Written on the phone');
    is('a note from the phone is on the computer', await arrives(computer, 'Written on the phone'));
    await phone.reload();
    await inside(phone);
    is(
      'both are still there after opening it again',
      (await arrives(phone, 'Written on the computer')) && (await arrives(phone, 'Written on the phone')),
    );
  }
  is('nothing broke on the page', !chrome.errors.length, chrome.errors.join('\n'));
} catch (error) {
  is('it ran to the end', false, [error.message, ...chrome.errors].join('\n'));
} finally {
  await chrome.close();
}
end();
