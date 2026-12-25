# Getting started

You need [pnpm](https://pnpm.io) 10.28.2 and Node 22.23+, 24.22+ or 26.12+ (`.nvmrc` says 26).

```sh
git clone https://github.com/bohat-y/chapter.git
cd chapter
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:4174. You land in an example group with made-up people. **Start your own** gives you an empty one. Open the same group in a second browser to see notes arrive live.

This is the real server: `pnpm dev` runs the Worker and its Durable Objects in Cloudflare's local runtime. What you write stays in `.cloudflare/state/` on your computer.

You don't need a Cloudflare account for this. Only **Suggest verses** and **From a photo** are off without one, because they use Cloudflare's AI. To turn them on, run `pnpm exec cf auth login` and start again. They count towards your free daily allowance.

## On your phone

With the phone on the same Wi-Fi:

```sh
pnpm dev:phone
```

Open **Invite** on the computer and scan the code. If the network keeps devices apart, run `cloudflared tunnel --url http://localhost:4174` and open the address it prints.

## Your own copy online

```sh
pnpm exec cf auth login
pnpm run deploy --mode staging --dry-run   # checks everything, uploads nothing
pnpm run deploy --mode staging
```

The names of the two sites are in `cloudflare.config.ts` and `scripts/release.mjs`. Change them to your own first. More in [Running it](operations.md).
