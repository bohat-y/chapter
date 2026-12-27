// Draws public/share.png, the picture that messengers show under a link to Chapter: the front door as the app
// draws it, seen from closer by, with its words beside it and a notebook on the table.
// The app has to be running. node scripts/share-picture.mjs [url]
import { readFileSync } from 'node:fs';
import { browser } from '../tests/browser/chrome.mjs';

const [url = 'http://127.0.0.1:4174/'] = process.argv.slice(2);
const logo = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const CLOSER = `
  .arch { transform: translate(568px, -238px) scale(1.65) !important; }
  .arch-sign { display: none !important; }
  .porch { position: absolute; left: 64px; top: 0; width: 470px; height: 630px; margin: 0; padding: 0;
    display: flex; flex-direction: column; justify-content: center; }
  .porch > :not(.name, h1, .lead) { display: none; }
  .porch .name { display: flex; align-items: center; gap: 14px; margin: 0 0 28px; color: var(--ink);
    font: 600 36px 'Fraunces Variable', serif; }
  .name svg { width: 56px; height: 56px; }
  .porch h1 { margin: 0; font-size: 70px; line-height: 1.06; text-align: left; }
  .porch .lead { margin: 26px 0 0; color: #4a453d; font-size: 37px; line-height: 1.3; text-align: left; }
  .party .notebook { position: absolute; z-index: 3; left: 50%; top: 87px; width: 98px; translate: -50%; overflow: visible; }
  .party .cup { translate: -10px; }
  .party .candle-lit { translate: 13px; }
`;
const NOTEBOOK = `<svg class="notebook" viewBox="0 0 92 34">
  <g stroke="#2f2a26" stroke-width="1.6" stroke-linejoin="round">
    <path d="M3 9Q24 1 46 9Q68 1 89 9L92 30Q68 22 46 31Q24 22 0 30Z" fill="#fffdf7" />
    <path d="M46 9V31" fill="none" />
    <path d="M70 21L87 -3L91 0L74 24L69 26Z" fill="#c39a45" />
  </g>
  <path d="M10 13q15-4 29 1M9 18q15-4 30 1M8 23q15-4 31 1M53 14q9-3 18-2M53 19q7-2 13-2" fill="none"
    stroke="#8a4145" stroke-width="1.7" stroke-linecap="round" />
</svg>`;

const chrome = await browser();
const page = await chrome.device('computer');
await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(url);
await page.locator('.arch .fig').first().waitFor();
await page.addStyleTag({ content: CLOSER });
await page.evaluate(
  ([logo, notebook]) => {
    document.querySelector('.porch').insertAdjacentHTML('afterbegin', `<div class="name">${logo}Chapter</div>`);
    document.querySelector('.porch .lead').textContent = 'For Bible studies and small groups';
    document.querySelector('.party').insertAdjacentHTML('beforeend', notebook);
  },
  [logo, NOTEBOOK],
);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000); // everybody sits still
await page.screenshot({ path: 'public/share.png' });
await chrome.close();
