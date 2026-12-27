// Google Chrome, driven by itself, for tests/site.mjs and tests/notebooks.mjs. CHROME=/path uses another one.
import { chromium } from 'playwright-core';

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  computer: { viewport: { width: 1280, height: 800 } },
};

export async function browser() {
  const chrome = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  const errors = [];
  return {
    errors,
    // Each device remembers its own things, as somebody's own phone does.
    async device(kind, kept = {}) {
      const context = await chrome.newContext({ ...SIZES[kind], locale: 'en-GB' });
      await context.addInitScript((entries) => {
        for (const [k, v] of entries) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v));
      }, Object.entries(kept));
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on('pageerror', (error) => errors.push(`${kind}: ${error.message}`));
      page.on('response', (r) => {
        if (r.status() >= 400) console.log(`       ${kind}: ${r.status()} for ${new URL(r.url()).pathname}`);
      });
      return page;
    },
    close: () => chrome.close(),
  };
}

export const inside = async (page) => {
  await page.locator('.room .council').waitFor();
  await page.locator('.welcome').waitFor({ state: 'detached' });
};

// Says what was looked at, and in the end whether all of it was right.
export function report(name) {
  let bad = 0;
  return {
    is(what, right, found = '') {
      console.log(
        `${right ? '  ok ' : '  NOT'}  ${what}${right || !found ? '' : `\n       ${String(found).slice(0, 600)}`}`,
      );
      if (!right) bad++;
    },
    end() {
      console.log(bad ? `${name}: ${bad} wrong` : `${name}: all right`);
      process.exitCode = bad ? 1 : 0;
    },
  };
}
