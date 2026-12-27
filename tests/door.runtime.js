// The files of one build, with its API behind them: stands where Cloudflare's edge stands. For tests/serve.mjs.
const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  png: 'image/png',
};
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) return env.APP.fetch(new Request(request, { cf: { country: 'NL' } }));
    const file = pathname === '/' ? '/index.html' : /\.\w+$/.test(pathname) ? pathname : `${pathname}.html`;
    const found = await env.FILES.fetch('http://files' + file);
    return new Response(found.status === 200 ? found.body : 'Not here', {
      status: found.status,
      headers: {
        'Content-Type': TYPES[file.split('.').pop()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      },
    });
  },
};
