// Stands where Cloudflare's edge stands: the files of one build, with its API behind them. For serve.mjs.
const TYPES = {
  css: 'text/css',
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
};

// `/` is one page, `/api/*` is everything under it.
const covers = (rule, pathname) => (rule.endsWith('*') ? pathname.startsWith(rule.slice(0, -1)) : pathname === rule);

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (env.WORKER_FIRST.some((rule) => covers(rule, pathname)))
      return env.APP.fetch(new Request(request, { cf: { country: 'NL' } }));
    return env.ASSETS.fetch(request);
  },
};

// What the Worker gets the files from, too.
export const Files = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const isFile = /\.\w+$/.test(pathname);
    const file = pathname === '/' ? '/index.html' : isFile ? pathname : `${pathname}.html`;
    const found = await env.FILES.fetch('http://files' + file);
    const headers = { 'Content-Type': TYPES[file.split('.').pop()] ?? 'text/plain', 'Cache-Control': 'no-store' };
    return new Response(found.ok ? found.body : 'Not here', { status: found.status, headers });
  },
};
