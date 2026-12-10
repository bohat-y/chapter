import { defineConfig } from 'vite';
import { networkInterfaces } from 'node:os';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { cloudflare } from '@cloudflare/vite-plugin';

// The Cloudflare plugin runs the Worker and its Durable Object inside Vite (config in
// cloudflare.config.ts); static assets are Vite's client build.
// `pnpm dev:phone` serves on the local network too, and tells the app its network
// address so the Invite sheet can show a QR code a phone on the same Wi‑Fi or hotspot can scan.
export default defineConfig(({ command }) => {
  const phone = command === 'serve' && process.env.CHAPTER_PHONE === '1';
  const addresses = phone ? Object.values(networkInterfaces()).flat().filter(a => a?.family === 'IPv4' && !a.internal).map(a => a.address) : [];
  return {
    plugins: [svelte(), cloudflare()],
    server: { host: phone ? '0.0.0.0' : '127.0.0.1', port: 4174, strictPort: true, allowedHosts: ['.trycloudflare.com'] },
    define: { __NETWORK_ADDRESSES__: JSON.stringify(addresses) },
  };
});
