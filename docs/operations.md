# Running it

One Cloudflare Worker serves the app and the API. Each group is one SQLite-backed Durable Object that keeps the notebook, checks every change and sends it to everyone over WebSockets. A second kind, `World` (`worker/world.js`), counts active groups by country for the map. A third, `Handover` (`worker/handover.js`), holds what one device leaves for another, for ten minutes at most. One small D1 database keeps what people write to us. The settings are in `cloudflare.config.ts`.

## Two sites

| | Address | Worker | Branch |
| --- | --- | --- | --- |
| Live | https://chapter-council.bohatyrr.workers.dev | `chapter-council` | `main` |
| Staging | https://chapter-staging.bohatyrr.workers.dev | `chapter-staging` | `staging` |

They share no data, except one database for feedback.

## From a change to the live site

1. Work goes into `staging`: small things directly, bigger ones from a `feat/…` branch.
2. A push to `staging` puts it on the test site. GitHub runs the checks, opens a notebook from the live version in the new one, opens the app in the middle of an update, and visits the test site: it starts a group on a computer, joins it on a phone and writes from both.
3. A release moves `main` to exactly the commit that was on the test site, and the live site follows. GitHub visits that too, but only looks.

`main` is locked: GitHub refuses anything that has not passed the checks, and nobody can rewrite or delete it. The lock is in [main-lock.json](main-lock.json). A copy of this repository needs it once: **Settings** → **Rules** → **Rulesets** → **New ruleset** → **Import a ruleset**.

### Releasing

Write what changed under **Next** in `CHANGELOG.md`, then:

```sh
pnpm run release --dry-run   # what would go live
pnpm run release             # 0.1.0 becomes 0.2.0
pnpm run release patch       # only fixes: 0.2.0 becomes 0.2.1
```

It sets the version, waits for the checks and the test site, moves `main`, waits for the live site and sets the tag. GitHub then publishes the notes as a release. It needs the [GitHub CLI](https://cli.github.com), signed in. If it stops halfway, run it again.

When a fix can't wait for what is on `staging`, start a `hotfix/…` branch from `main` and run the release from there. It skips the test site, so try it by hand first. Afterwards merge `main` back into `staging`.

### Visiting a site by hand

```sh
pnpm run test:site staging   # looks and writes; `live` only looks
```

Every visit to staging leaves one small group behind, which is not on the world map.

## Deploying by hand

```sh
pnpm run deploy --mode staging   # staging
pnpm run deploy                  # live
```

Both run every check first, build for that one site and upload exactly that. Add `--dry-run` to stop before the upload. The version is tagged with the commit it came from. The app shows the same commit under **Settings → About Chapter**.

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) does the same on each push once a Worker is connected to this repository (Worker → **Settings** → **Builds** → **Connect**):

| | `chapter-council` | `chapter-staging` |
| --- | --- | --- |
| Production branch | `main` | `staging` |
| Build command | leave empty | leave empty |
| Deploy command | `pnpm run deploy` | `pnpm run deploy --mode staging` |
| Builds for other branches | off | off |

To go back, open the Worker's **Deployments** and roll back to an earlier version. That changes the code, not the notes. Cloudflare refuses this across a change of Durable Object classes, so a site can't go back to a version from before its newest class. That is `Handover`, added on 25 December 2026. A group's data can be put back to a moment in the last 30 days with [point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api).

`cf` sends usage statistics to Cloudflare unless `DO_NOT_TRACK=1` is set.

## Search engines

They may list the front page of the live site and nothing else. Every other answer says `X-Robots-Tag: noindex`: groups, photos, feeds, the drafts of the privacy page and the terms, and all of the test site. `public/_headers` says it for the files, and `worker/listing.js` for what the Worker answers. That is why `/` goes through the Worker too, and counts as one of its requests.

`robots.txt` must never forbid a page that is not to be listed. Then a search engine doesn't open it, never sees that header, and can list the bare address if it finds it somewhere.

The words of the front door are in `index.html` as well, for search engines that don't run the app. Change them together with `src/Welcome.svelte`; `pnpm run test:site` says when they differ. The picture under a shared link is `public/share.png`, drawn by `scripts/share-picture.mjs`.

After a move to another address, change it in `shared/sites.js`. What people have on their phone (who they are, their groups and highlights) belongs to the old address and does not move along by itself.

## Storage and limits

Each group is one Durable Object. Its notebook is one record of at most 1.8 MB. Photos are kept beside it, one by one, in the same object (`worker/photos.js`): a note only names its photo, and `GET /api/rooms/<room>/photos/<id>` returns it with a cache lifetime of a year. A notebook from before this is moved over when the group is next opened.

Cloudflare has no hard limit you can set on stored data, so one small object, `Budget` (`worker/budget.js`), keeps the sum for all groups and is asked before a photo is kept and before a group begins.

| Limit | Where |
| --- | --- |
| 1 GB for the whole project, of which photos may take 80% | `STORAGE_MB` in `cloudflare.config.ts` |
| About 9,000 of the 10,000 AI neurons Cloudflare gives a day for free. Each run is counted at the most it can cost. | `AI_NEURONS_A_DAY` in `cloudflare.config.ts` |
| 2,000 ideas in all, 100 a day from one site, 2,000 characters each: about 16 MB at the very most | a trigger and checks in the database itself, `migrations/0001_ideas.sql` |
| 200 photos in a group, 20 an hour from one person, 30 days to put a deleted one back | `LIMITS` in `shared/state.js` |
| 40 photos, 10 new groups, 12 device codes, 6 AI requests and 5 ideas a minute, from one address and Cloudflare location | rate limits in `cloudflare.config.ts` |

When photos are full, notes still work. When everything is full, new groups cannot begin and existing ones go on, so the total can end up slightly above the limit. A group counts from the first time it is opened with this version.

## Another device

**Settings → Use on another device** makes a code of 8 letters and numbers. The key, name, groups and highlights of that person go into a `Handover` object, encrypted with the code. The code itself is not stored: the object's name and the encryption key are both derived from it. It works once. The object empties itself when the other device has everything, or after ten minutes.

If the other device was somebody else in one of the groups, that person's notes, replies, reactions and answers move over (`hand-over` in `shared/state.js`), so nobody sits at the table twice.

## Feedback

What people send from Settings goes into the D1 database `chapter-ideas`, for the live site and staging together. `sites` and `builds` say where and in which version it was written, `ideas` holds the text, and `addresses` the emails of those who want an answer. Read them with `pnpm dashboard`, or in Cloudflare under **Storage & databases** → **D1**. Deleting an idea deletes its address too.

`pnpm dev` keeps a copy of its own on your computer. New tables are a new file in `migrations/`. Put them into the real database before the version that needs them goes out:

```sh
pnpm exec cf d1 migrations apply 30787877-bbbf-489f-bf70-ddfb592ab2a5
```

## Watching it

`pnpm dashboard` puts everything on one page and opens it: what people did, what they wrote to us, requests and errors, AI, storage, updates and CI builds, for the live site and for staging, over the last seven days. It reads Cloudflare through the signed-in `cf` CLI and writes `.cache/dashboard.html`, which stays on your computer. Run it again for fresh numbers. The same charts can be made by hand in Cloudflare with the queries in [dashboard.md](dashboard.md).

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
