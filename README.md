# Chapter

A mobile-first shared notebook for an in-person discussion. The paper is the table, and the people in your circle sit along its edge. Previous prototypes in `../concepts` and artwork in `../design-mockups` are preserved.

## Run

Use pnpm 10.28.2 (pinned in `package.json`) and Node 22.23+, 24.22+ or 26.12+ (the `cf` CLI requires it; `.nvmrc` pins 26).

```sh
cd chapter
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://127.0.0.1:4174**. The initial room is a sample gathering, clearly labelled, with three fictional participants. Use **Invite → Start a new circle** for a blank notebook. Two independent browser profiles opening the same circle link can share contributions immediately.

`pnpm dev` runs `cf dev`: Vite with the Cloudflare Vite plugin, so the real Worker and Durable Object run in the local Workers runtime alongside hot-reloading frontend code. Local notebooks persist in `.cloudflare/state/`. (Earlier Wrangler-based previews kept theirs in `.wrangler/`; those are not carried over.)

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
pnpm dev:phone
```

This serves on the local network as well. Open **Invite** in the app on the computer and scan the QR code with the phone (or type the “Network” address the terminal prints). Plain http works; nothing in the app needs a secure context. If the network blocks devices from reaching each other, an HTTPS tunnel works from anywhere: install `cloudflared`, run `cloudflared tunnel --url http://localhost:4174`, and open the `trycloudflare.com` address it prints.

## Cloudflare

The production target is a Worker with static assets and one SQLite-backed Durable Object per circle. The object persists the notebook, serializes validated mutations, and broadcasts over hibernation-compatible WebSockets. There is no separate database, paid AI dependency, or third-party real-time service. The client uses HTTP for acknowledged mutations and WebSockets for shared updates; the object also accepts mutations over its socket.

The project uses Cloudflare's `cf` CLI (open beta). After signing in with your own Cloudflare account:

```sh
pnpm exec cf auth login
pnpm run deploy --dry-run   # checks, production build and release validation; no upload
```

Cloudflare configuration lives in `cloudflare.config.ts`. Vite compiles the Svelte frontend to Worker static assets. The Worker serves the existing room API, and each `CouncilRoom` continues to read and write the existing `notebook` storage key. The project uses a frozen pnpm lockfile and sets `ignore-scripts=true` for installation. `cf` sends usage telemetry by default; set `DO_NOT_TRACK=1` to turn it off. No cloud deployment is performed by running the local preview. Local data is not automatically copied into a deployed room. Cloudflare's account quotas still apply.

## Circles, feeds and edit history

**Circle menu → Atom feed → Create subscription link** gives each member a personal read-only link. Paste it into a feed reader that supports Atom. The newest 100 visible notes, questions, replies and gatherings are included, including existing notebook content. An edit updates the same entry. Deleted material disappears on the next fetch, although readers may retain downloaded entries. Photos and sketches contribute their captions. **Replace link** and **Revoke my subscription** invalidate only this member's old link. A hosted feed reader needs a reachable URL; a local reader on the same network can use the LAN preview.

The feed URL contains a private bearer token and an opaque object identifier. Subscription storage contains token hashes. Feed entries omit the editable room invitation. A lost browser identity also loses control of its subscription, just as it loses ownership of its notes.

**Note menu → Edit history** shows the author the current text and up to 20 preceding text versions. The prior text and the edited notebook commit together. History starts with the first edit after this feature is installed. For whole-circle operational recovery, SQLite Durable Objects also support [point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api).

**Start a new circle** explicitly creates a room. A missing invitation returns 404. The built-in demo initializes on first open. The creation endpoint permits 10 attempts per minute per connecting address per Cloudflare location; people on the same Wi-Fi share that creation allowance. Existing circles and normal editing do not use it.

## Releases

`pnpm run deploy --dry-run` runs the tests against the compiled Worker and validates the release locally. For an intentional release, `pnpm run deploy --tag v0.2.0 --message "Circle subscriptions"` runs those checks and uploads the same prebuilt output. A version-and-time tag and message are generated when omitted. Worker versions track code and assets. Note history and whole-circle recovery are separate. Preview builds use their own Durable Object namespace.

## Storage and limits

Each group is one Durable Object. Its notebook is one record of at most 1.8 MB. Photos are kept beside it, one by one, in the same object (`worker/photos.js`): a note only names its photo, and `GET /api/rooms/<room>/photos/<id>` returns it with a cache lifetime of a year. A notebook from before this is moved over when the group is next opened.

Cloudflare has no hard limit you can set on stored data, so one small object, `Budget` (`worker/budget.js`), keeps the sum for all groups and is asked before a photo is kept and before a group begins.

| Limit | Where |
| --- | --- |
| 1 GB for the whole project, of which photos may take 80% | `STORAGE_MB` in `cloudflare.config.ts` |
| About 9,000 of the 10,000 AI neurons Cloudflare gives a day for free. Each run is counted at the most it can cost. | `AI_NEURONS_A_DAY` in `cloudflare.config.ts` |
| 200 photos in a group, 20 an hour from one person, 30 days to put a deleted one back | `LIMITS` in `shared/state.js` |
| 40 photos and 10 new groups a minute, and 6 AI requests, from one address and Cloudflare location | rate limits in `cloudflare.config.ts` |

When photos are full, notes still work. When everything is full, new groups cannot begin and existing ones go on, so the total can end up slightly above the limit. A group counts from the first time it is opened with this version.

## Observability

`pnpm dashboard` puts everything on one page and opens it: what people did, requests and errors, AI, storage, updates and CI builds, for the live site and for staging, over the last seven days. It reads Cloudflare through the signed-in `cf` CLI and writes `.cache/dashboard.html`, which stays on your computer. Run it again for fresh numbers. The same charts can be made by hand in Cloudflare with the queries in `docs/dashboard.md`.

`pnpm stats` shows how Chapter is used: groups, people and notes day by day, what people do, the AI, what was turned away and the storage in use. `pnpm stats 30` covers 30 days, up to 92. It reads Workers Analytics Engine, where `worker/stats.js` writes one line for every event: its kind, a code for the group, and a code for the person that changes every day. No names, words or invitation links are recorded.

The same can be charted in the dashboard for seven days. Open the Worker's Observability, make a query on `event = room.command` and group it by `command`, `detail`, `group` or `person`, or on `event = chapter.open`, `chapter.scan`, `chapter.verses`, `chapter.ai-limit`, `chapter.storage` or `chapter.storage-full`. Queries can be saved there. The AI Gateway `chapter-ai` has its own page with requests, tokens and errors for each model.

The Worker config enables Workers Logs, Workers Traces (10% head sampling) and Workers Issues. Logging samples 100% of application events. Automatic invocation logs are disabled and query strings are redacted. Traces and issue context may still include resource paths containing a private-by-link room ID. Restrict access to that diagnostic data as you would access to room invitations. The Worker build generates a source map alongside its bundle.

Run `pnpm metrics` for a terminal write-health dashboard covering the last 24 hours, or `pnpm metrics 6` for six hours. It queries aggregate Workers Logs with the signed-in `cf` profile or a read-authorized Cloudflare API token. It reports status counts and successful-write p95 latency, p95 broadcast bytes and socket send failures by operation. An empty time window is shown explicitly.

In Workers & Pages, select `chapter-council` and open Observability. Filter structured logs on `event = room.command`. Use the same time window and deployment when comparing metrics.

| Operational question | What to inspect |
| --- | --- |
| Are writes failing? | Count command events grouped by `status` and `transport`. A 409 is a rejected stale edit or placement conflict. Unexpected failures have status 500 where the handler can respond and are reported to Issues. Runtime resets may also appear as failed invocations. |
| Are rooms becoming slow? | Chart p95 `durationMs` and `saveMs` for successful commands. Inspect sampled `room.save` and `room.broadcast` spans. Use native Worker and Durable Object metrics for traffic, CPU and storage. |
| Is sending the whole notebook becoming expensive? | Chart p95 `broadcastBytes` (one encoded socket message), `recipients`, and the sum of `sendFailures`. The per-command attempted socket volume is `broadcastBytes × recipients`. HTTP responses add separate traffic. |
| Is a failure recurring? | Open Workers Issues for the Worker, then inspect the grouped exception, deployment version and source-mapped stack. Issue notifications need a destination configured in the Cloudflare account. |

Command events contain operational fields only. Successful commands record their validated operation name. Routine validation failures return a client error. Unexpected failures emit an error with a sanitized message and a stack. Per-command events begin after transport parsing, so malformed frames and early request rejections are excluded from these counts. Build-time checks are local. Stored traces, dashboard data, account quotas and notification delivery can be verified after a deployment.

## First-version boundaries

Circles are private-by-link, with no account login or host roles. Anyone with a circle link can read it and join. Each browser keeps a random editing credential; the server checks ownership and only broadcasts public member data. Clearing browser storage loses that browser's editing identity. There are no fabricated presence indicators: “Shared live” describes your connection, and “at the table” counts members, not necessarily people currently online.

Limits per circle: 24 members, 200 gatherings, 100 future themes and about 1.8 MB of stored content. Each gathering allows 200 active contributions; each contribution allows 100 responses. Images are limited to 250 KB after resizing and do not count towards the 1.8 MB (see Storage and limits). There is no account recovery.

The initial `demo` circle is shared by everyone using that deployment; use a new circle for real discussions. Fonts are loaded from Google Fonts, with system fallbacks; the figures are hand-written SVG.

## Checks

```sh
pnpm check
```

Runs the state, transport and validation tests, builds both bundles with `cf build`, then exercises conflicting writes and a live WebSocket against the compiled Worker using isolated Durable Objects in a temporary folder in `workerd test`. It uses no network listener or Cloudflare account. With the preview running, `node scripts/shoot.mjs` saves mobile and desktop screenshots, `node scripts/participants.mjs` seeds local circles with 1–6 participants and screenshots each, and `node scripts/profile.mjs [url] [outDir]` records Chrome traces (open them in DevTools → Performance → Load profile, or ui.perfetto.dev, for flame charts) for desktop and a 4×-throttled phone, samples the JS heap and DOM, measures frame intervals, runs a re-render leak check and writes `summary.json` (all three need a Playwright install; see the script headers).
