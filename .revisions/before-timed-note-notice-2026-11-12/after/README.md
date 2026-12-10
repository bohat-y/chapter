# Chapter

A mobile-first shared notebook for an in-person discussion. The paper is the table, and the people in your circle sit along its edge. Previous prototypes in `../concepts` and artwork in `../design-mockups` are preserved.

## Run

Use Node 22.23+, 24.22+ or 26.12+ (the `cf` CLI requires it; `.nvmrc` pins 24).

```sh
cd chapter
npm install
npm run dev
```

Open **http://127.0.0.1:4174**. The initial room is a sample gathering, clearly labelled, with three fictional participants. Use **Invite → Start a new circle** for a blank notebook. Two independent browser profiles opening the same circle link can share contributions immediately.

`npm run dev` runs `cf dev`: Vite with the Cloudflare Vite plugin, so the real Worker and Durable Object run in the local Workers runtime alongside hot-reloading frontend code. Local notebooks persist in `.cloudflare/state/`. (Earlier Wrangler-based previews kept theirs in `.wrangler/`; those are not carried over.)

## In this version

- **Notes and questions** on a paper notebook, one notebook per gathering. Notes can be text, a sketch or a photo, and can answer one of the gathering’s questions. Questions show all together or one at a time (swipe or use the arrows), and collapse. Replies (the latest shows on the card), likes with names, “bring up” reactions, editing your own words and undoable deletes.
- **Bible verses inline.** Type a reference anywhere — “John 3:16”, “1 Cor 13:4-7”, “Ps 23”, “Jude 3” — and the passage appears with it. Add a version to quote it specifically (“John 3:16 KJV”, “Ps 23 (BBE)”); otherwise each person reads in the version they chose (circle menu → Bible version). Bundled, all public domain: World English Bible, King James Version, American Standard Version, Bible in Basic English. The composer suggests book names and previews passages; tapping a reference opens it with a version switcher.
- **Plan**, a full-screen view: the next gathering (date, time, place, this week’s reading, Add to calendar), later gatherings by month, past gatherings with search, a month calendar, and topic ideas to schedule. Gatherings can repeat weekly, be edited or cancelled (with undo). ‹ › next to the date hop between gatherings.
- **Order and placement.** New notes arrive at the top. Drag a full card directly into any column and slot (hold first on touch screens). The chosen column is saved independently of reading order, and unrelated cards keep their columns. Empty columns accept drops too. The card lifts above the paper and its placeholder shows the actual destination. Release to save; Escape or dropping outside the notebook cancels. Keyboard users can focus a card and use Alt + arrow keys (up/down within a column, left/right between columns), or the existing note menu. Narrow phones show a readable list without erasing saved desktop columns. There is no sorting toolbar or separate Arrange screen.
- **Gestures** on touch screens: hold a note to pick it up; swipe right to like it, or left to reveal Reply · Save · Delete (your own notes). Delete needs a tap and can be undone. Ordinary vertical swipes scroll. Tap a note to read it; its ⋯ menu holds other actions. Swipe through questions, notes in detail and calendar months; drag a sheet down to close it. Screen-edge touches remain available to the system’s back gesture.
- **Companions.** Each person picks a figure — C. S. Lewis, G. K. Chesterton, Augustine or Peter — drawn as flat ink-and-colour illustrations along the top of the paper and as avatars on notes. They breathe, blink, nod at likes and hop when someone posts. Tap one to see that person’s notes. The figures never speak for their namesakes.
- **Invite** with a QR code, the link, and the system share sheet.
- **Live sharing.** Notes and reactions appear automatically across connected devices. The notebook preserves the visible note while you read further down; a new-notes button appears for six seconds at any scroll position and jumps to incoming notes that are already loaded. Further arrivals restart the timer. Updates received during a card gesture apply automatically on release; reconnection is automatic. A first visit asks for a name and figure before joining.
- Export to JSON, invitation links, responsive layout, keyboard support and reduced-motion support.

## Test on a phone

On the same Wi‑Fi, or with the computer on your phone’s hotspot:

```sh
npm run dev:phone
```

This serves on the local network as well. Open **Invite** in the app on the computer and scan the QR code with the phone (or type the “Network” address the terminal prints). Plain http works; nothing in the app needs a secure context. If the network blocks devices from reaching each other, an HTTPS tunnel works from anywhere: install `cloudflared`, run `cloudflared tunnel --url http://localhost:4174`, and open the `trycloudflare.com` address it prints.

## Cloudflare

The production target is a Worker with static assets and one SQLite-backed Durable Object per circle. The object persists the notebook, serializes validated mutations, and broadcasts over hibernation-compatible WebSockets. There is no separate database, paid AI dependency, or third-party real-time service. The client uses HTTP for acknowledged mutations and WebSockets for shared updates; the object also accepts mutations over its socket.

The project uses Cloudflare's `cf` CLI (open beta). After signing in with your own Cloudflare account:

```sh
npx cf auth login
npm run deploy        # cf deploy; `npx cf deploy --dry-run` needs no credentials
```

Worker configuration, including the SQLite Durable Object export, is in `cloudflare.config.ts`; `vite.config.js` registers the Cloudflare Vite plugin, and the client build is the static assets. `wrangler.jsonc` is kept only for reference and is ignored by `cf`. `cf` sends usage telemetry by default; set `DO_NOT_TRACK=1` to turn it off. No cloud deployment is performed by running the local preview. Local data is not automatically copied into a deployed room. Cloudflare's account quotas still apply.

## First-version boundaries

Circles are private-by-link, with no account login or host roles. Anyone with a circle link can read it and join. Each browser keeps a random editing credential; the server checks ownership and only broadcasts public member data. Clearing browser storage loses that browser's editing identity. There are no fabricated presence indicators: “Shared live” describes your connection, and “at the table” counts members, not necessarily people currently online.

Limits per circle: 24 members, 24 gatherings, 100 future themes and about 1.8 MB of stored content. Each gathering allows 200 active contributions; each contribution allows 100 responses. Images are limited to 250 KB after resizing. Export and start a new circle when full. There is no offline submission queue, account recovery or attachment storage service in this version.

The initial `demo` circle is shared by everyone using that deployment; use a new circle for real discussions. Fonts are loaded from Google Fonts, with system fallbacks; the figures are hand-written SVG.

## Checks

```sh
npm run check
```

Runs syntax checks, state/ownership/concurrency-validation tests, and a production build. With the preview running, `node scripts/shoot.mjs` saves mobile and desktop screenshots, `node scripts/participants.mjs` seeds local circles with 1–6 participants and screenshots each, and `node scripts/profile.mjs [url] [outDir]` records Chrome traces (open them in DevTools → Performance → Load profile, or ui.perfetto.dev, for flame charts) for desktop and a 4×-throttled phone, samples the JS heap and DOM, measures frame intervals, runs a re-render leak check and writes `summary.json` (all three need a Playwright install; see the script headers).
