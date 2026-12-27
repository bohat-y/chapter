// Google Chrome, driven by itself. CHROME=/path/to/another uses that one.
import { chromium } from 'playwright-core';

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  computer: { viewport: { width: 1280, height: 800 } },
};

export async function browser() {
  const { CHROME } = process.env;
  const chrome = await chromium.launch(CHROME ? { executablePath: CHROME } : { channel: 'chrome' });
  const errors = [];
  return {
    errors,
    // Each device remembers its own things, as somebody's own phone does. `kept` is what it knows already.
    async device(kind, kept = {}) {
      const context = await chrome.newContext({ ...SIZES[kind], locale: 'en-GB' });
      await context.addInitScript((entries) => {
        for (const [key, value] of entries) {
          if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
        }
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

// In the group, with the door behind you.
export async function inside(page) {
  await page.locator('.room .council').waitFor();
  await page.locator('.welcome').waitFor({ state: 'detached' });
}

// Whether something appears, instead of an error when it doesn't.
export const appears = (locator) =>
  locator
    .first()
    .waitFor()
    .then(
      () => true,
      () => false,
    );

// Says what was looked at, and in the end whether all of it was right.
export function report(name) {
  let wrong = 0;
  return {
    is(what, right, found = '') {
      console.log(`${right ? '  ok ' : '  NOT'}  ${what}`);
      if (right) return;
      wrong++;
      if (found) console.log(`       ${String(found).slice(0, 600)}`);
    },
    end() {
      console.log(`${name}: ${wrong ? `${wrong} wrong` : 'all right'}`);
      process.exitCode = wrong ? 1 : 0;
    },
  };
}
