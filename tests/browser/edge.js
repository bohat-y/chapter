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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) return env.APP.fetch(new Request(request, { cf: { country: 'NL' } }));
    const isFile = /\.\w+$/.test(pathname);
    const file = pathname === '/' ? '/index.html' : isFile ? pathname : `${pathname}.html`;
    const found = await env.FILES.fetch('http://files' + file);
    const headers = { 'Content-Type': TYPES[file.split('.').pop()] ?? 'text/plain', 'Cache-Control': 'no-store' };
    return new Response(found.ok ? found.body : 'Not here', { status: found.status, headers });
  },
};
