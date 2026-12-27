import { defineConfig } from 'vite';
import { networkInterfaces } from 'node:os';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { cloudflare } from '@cloudflare/vite-plugin';
import { SITES } from './shared/sites.js';

// The Cloudflare plugin runs the Worker and its Durable Object inside Vite (config in
// cloudflare.config.ts); static assets are Vite's client build.
// `pnpm dev:phone` serves on the local network too, and tells the app its network
// address so the Invite sheet can show a QR code a phone on the same Wi‑Fi or hotspot can scan.
// What Settings → About says: the version, and the commit it was made from with the day of it.
function build(command, mode) {
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  if (command === 'serve') return { version, commit: '', from: 'Local copy', on: '' };
  let commit = '',
    on = '';
  try {
    [commit, on] = execFileSync('git', ['log', '-1', '--format=%h %cs'], { encoding: 'utf8' }).trim().split(' ');
  } catch {
    // Not a git checkout: the version alone will do.
  }
  return { version, commit, from: [commit, mode === 'staging' && 'test site'].filter(Boolean).join(', '), on };
}

// Every page says which version it is, so that tests/browser/site.mjs knows when a new one has arrived.
const stamp = ({ version, commit }) => ({
  name: 'chapter-version',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { name: 'version', content: `${version} ${commit}`.trim() }, injectTo: 'head' },
  ],
});

// What search engines and messengers read: where a page is, and which pages to look at.
const signpost = (site) => ({
  name: 'chapter-signpost',
  transformIndexHtml: (html) => html.replaceAll('%SITE%', site),
  applyToEnvironment: ({ name }) => name === 'client',
  generateBundle() {
    const file = (fileName, ...lines) => this.emitFile({ type: 'asset', fileName, source: lines.join('\n') + '\n' });
    const isLive = site === SITES.live;
    file(
      'robots.txt',
      '# Everything may be read, also what must not be listed: a page says so itself (X-Robots-Tag).',
      'User-agent: *',
      'Disallow:',
      ...(isLive ? ['', `Sitemap: ${site}/sitemap.xml`] : []),
    );
    if (isLive)
      file(
        'sitemap.xml',
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${site}/</loc></url>`,
        '</urlset>',
      );
  },
});

export default defineConfig(({ command, mode }) => {
  const made = build(command, mode);
  const site = command === 'serve' ? '' : mode === 'staging' ? SITES.staging : SITES.live;
  const phone = command === 'serve' && process.env.CHAPTER_PHONE === '1';
  const addresses = phone
    ? Object.values(networkInterfaces())
        .flat()
        .filter((a) => a?.family === 'IPv4' && !a.internal)
        .map((a) => a.address)
    : [];
  return {
    plugins: [svelte(), cloudflare(), stamp(made), signpost(site)],
    environments: { client: { build: { rollupOptions: { input: ['index.html', 'privacy.html', 'terms.html'] } } } },
    server: {
      host: phone ? '0.0.0.0' : '127.0.0.1',
      port: 4174,
      strictPort: true,
      allowedHosts: ['.trycloudflare.com'],
    },
    define: { __NETWORK_ADDRESSES__: JSON.stringify(addresses), __BUILD__: JSON.stringify(made) },
  };
});
