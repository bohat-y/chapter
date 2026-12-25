# Chapter — v2 architecture & migration plan

> Status: **proposed**. This replaces the current single-package app
> (imperative `src/app.js` controller + JS Worker/DO) with a layered design built
> around a shared Rust core. Written to be acted on and edited.

## 1. Why rebuild

The v1 prototype works and the product thinking is good, but the code has three
structural problems that will not scale:

1. **No clear core.** The domain rules (`shared/state.js` `applyCommand`) are the
   one well-factored piece, but everything else — a 1,259-line `src/app.js`
   controller that builds UI as `innerHTML` strings and routes a giant
   `data-action` switch — mixes transport, view, and logic. It is the main XSS
   surface and the main thing that slows change.
2. **Logic can't be reused off the Worker.** The rules are JS, so a native mobile
   client would have to reimplement (and drift from) them.
3. **One room per Durable Object is right, but there's no home for anything that
   spans rooms** — churches, past-topic search, the world map.

### Goals

- **One domain core, written once, run everywhere** (Cloudflare Worker + native
  mobile), with types generated *from* it so the UI can't drift.
- **A UI that is components, not string-built HTML.**
- **Clear seams:** `core` (pure rules) → `worker` (transport/storage) → `web`
  (view) → `mobile` (shell). Each testable alone.
- **Feature flags and a real staging environment from day one.**
- Keep what's already good: DO-per-circle, SQLite-in-DO, hibernatable
  WebSockets, private-by-link, public-domain Bibles, the calm product design.

## 2. Target architecture

```
┌──────────────────────────────────────────────────────────────┐
│ core  (Rust crate, no I/O — the "pile of junk" problem solved) │
│   • types: State, Note, Topic, Command, Member, Flags…         │
│   • reducer: apply_command(state, cmd, identity, now) → State  │
│   • validation, Bible reference parsing, ordering, limits      │
│   • #[derive(Serialize, Deserialize, ts_rs::TS)]               │
│   compiles to:  wasm32-unknown-unknown (Worker)  +  native (mobile) │
└───────────────┬───────────────────────────────┬──────────────┘
                │                                │
    ┌───────────▼──────────┐          ┌──────────▼───────────┐
    │ worker (workers-rs)   │          │ mobile (Tauri 2)      │
    │  • Router (fetch)     │          │  • same Svelte UI     │
    │  • CircleRoom = DO     │          │  • core via FFI       │
    │    (SQLite + WS hib.) │          │  • local-first + sync │
    │  • D1 / R2 bindings   │          └──────────┬───────────┘
    └───────────┬──────────┘                     │
                │  serves static assets +         │ loads
                │  /api (HTTP + WebSocket)        │
    ┌───────────▼─────────────────────────────────▼───────────┐
    │ web  (Svelte 5 + TS)                                      │
    │  • components (Notebook, Room, Composer, Plan, World…)    │
    │  • typed command client (types generated from core)      │
    │  • no innerHTML; verses/sketches as components            │
    └──────────────────────────────────────────────────────────┘

Storage roles:
  • Durable Object  (one per circle)  → the notebook: source of truth, live edits
  • D1              (one, account-wide) → cross-circle: churches, topic search, world map
  • R2              (one bucket)        → sketches & photos (out of the DO byte budget)
```

### 2.1 The core crate (the heart of the rebuild)

A plain Rust library crate, **no network, no storage, no `js-sys`** — just data
and rules. It is a direct, faithful port of today's `shared/state.js`:

- `State`, `Topic`, `Note`, `Member`, `Theme`, `Reaction`, `Command` (a Rust
  `enum Command { Join{..}, AddNote{..}, MoveNote{..}, … }`), `CommandError`.
- `apply_command(prev: &State, cmd: Command, id: Identity, now: i64) -> Result<State, CommandError>`
  — the single reducer, identical rules on server and mobile.
- Pure helpers already in v1: `ordered_notes`, `vacant_column`, column
  normalization, size limits, `safe_url`, drawing normalization, Bible reference
  parsing.
- `Flags` (see §5) resolved as data and passed in, so the core stays pure.

Because it's pure, it is trivially unit-tested with `cargo test` (porting the
existing `tests/state.test.js` cases), and it is the **one** definition of
"what a valid change is."

### 2.2 The worker crate (workers-rs)

Thin shell around `core`. Responsibilities only a server has:

- **Router** (`#[event(fetch)]`): room create/read, `/api/rooms/:id/command`,
  `/api/rooms/:id/socket`, feeds, history, subscriptions — same surface as v1.
- **`CircleRoom` Durable Object** (`#[durable_object]`): holds the notebook in
  SQLite storage; serializes mutations with `block_concurrency_while`; calls
  `core::apply_command`; broadcasts over **hibernatable** WebSockets
  (`state.accept_web_socket`, `web_socket_message`, `set_web_socket_auto_response`
  for ping/pong — the v1 behaviour, in Rust).
- **Bindings:** the DO namespace, `D1` database, `R2` bucket, and `[vars]` for
  flags. Reads/writes D1 and R2; projects room data to D1 (§4).

The DO stays the source of truth for a circle. The server never trusts the
client's view of the rules — it re-runs `core::apply_command` and only broadcasts
`core`-validated state, exactly as today.

### 2.3 The web package (Svelte 5 + TS)

The current hybrid (Svelte shell + imperative `app.js`) becomes **all
components**. The 1,200-line controller is replaced by:

- A small **typed command client** (`command(cmd: Command): Promise<State>`) over
  HTTP + a WebSocket store — `Command`/`State` types are **generated from the
  core crate**, so a renamed field is a compile error, not a runtime surprise.
- Feature-by-feature components: `Room` (the Now/Notes split from the new
  design), `Notebook`, `Composer`, `Plan`, `World`, `NoteDetail`, `Sheet`,
  `Figure`, `Table`. Each sheet/menu that is an `innerHTML` string today becomes
  a component; `richText`/`versesHtml` become components that escape by
  construction.
- Built by Vite to static assets the Worker serves.

### 2.4 The mobile package (deferred — see §10)

**Decision deferred.** The leading candidate is **Tauri 2**, because it reuses
*both* shared pieces — the Svelte UI *and* the Rust `core` (via FFI) — so "native
mobile" would be one Svelte build + the same reducer running locally, syncing to
the Worker. The alternative is bare UniFFI bindings into SwiftUI/Compose (more
truly native, but duplicates the UI per platform). `core`, `worker`, and `web`
are built so this choice stays open; nothing before Phase 6 depends on it.

## 3. Repository layout

A Cargo workspace + pnpm workspace side by side:

```
chapter/
  Cargo.toml                # [workspace] members = core, worker
  crates/
    core/                   # the pure domain crate
      src/{lib,state,command,bible,flags}.rs
      tests/state.rs        # ported from tests/state.test.js
    worker/                 # workers-rs Worker + CircleRoom DO
      src/{lib,router,room,d1,r2,feed}.rs
      build → worker-build
  packages/
    web/                    # Svelte 5 + TS (today's src/, de-stringified)
      src/lib/{client,stores}.ts
      src/lib/generated/types.ts   # ← ts-rs output, checked in
      src/components/*.svelte
    mobile/                 # Tauri 2 (reuses web/ as its frontend)
  bindings/                 # ts-rs type-gen binary (core → types.ts)
  migrations/               # D1 SQL migrations (cf d1 migrations apply)
  cloudflare.config.ts      # bindings + [env.staging]/[env.production]
  docs/architecture.md      # this file
```

## 4. Data: three stores, clear roles

**Durable Object — one per circle (unchanged role).** The notebook lives here:
notes, questions, topics, members, order/columns, edit history. Source of truth,
low-latency live edits, hibernatable sockets. Media moves out (below).

**D1 — one account-wide database.** Everything that spans circles:

- `churches` — the registry behind "Circles around the world": id, display name,
  city, region, meeting cadence. **Opt-in only.**
- `circle_directory` — a circle's *opt-in* public projection: `room_id`,
  `church_id`, coarse location (city-level, no precise coords), **current topic
  title only** — never names or notes. Powers the world map (§ matches the design:
  "names and notes stay inside the room").
- `topic_index` — past-topic search across a church's circles, using **D1 FTS5**
  (`CREATE VIRTUAL TABLE … USING fts5`). Replaces the v1 in-DO client-side search.

**Projection flow:** the DO is authoritative; when a circle opts in or changes
its public topic, the DO *projects* the allowed fields to D1 (a write from the DO
to the `D1` binding). D1 is a read model for cross-cutting queries; it is never
the source of truth for a room, and it only ever holds what a circle chose to
publish.

*(Built 2026-12-25: the world map counts active groups by country, and nothing more. Each group's Durable Object tells one small ledger, `worker/world.js`, its country and the day, once a day, and any member can turn that off in Settings. The directory above, with a city and a topic, is not built and stays opt-in.)*

*(Decided 2026-12-24: photos are kept one by one in the group's own Durable Object instead, with one limit for the project; see "Storage and limits" in the README. R2 stays the next step if that is outgrown.)*

**R2 — one bucket for media.** Sketches and photos (today base64 in the DO,
250 KB, pressing on the 1.8 MB room budget) become R2 objects keyed
`circles/<room>/<note>/<hash>`. The note stores the key, not the bytes. Benefits:
removes the DO byte-budget pressure, allows larger/more images, cacheable. Upload
path: client → Worker (validates type/size via `core`) → R2; served via the
Worker (private-by-link, with a `Cache-Control: private`-style policy).

## 5. Feature flags

Three layers, resolved into one `Flags` struct that the core and UI both read:

1. **Environment flags** — per-environment `[vars]` in `cloudflare.config.ts`
   (`[env.staging.vars]` vs `[env.production.vars]`). Coarse on/off per deploy.
   Example: `JOIN_FLOW = "chair"` in prod, `"arch"` in staging.
2. **Per-circle flags** — stored in the DO, so a circle (or you, for a pilot
   group) can opt into a behaviour. Returned with state; the core can branch on
   them.
3. **Per-viewer flags** — `localStorage` for personal/dev toggles (never trusted
   by the server).

Resolution order: per-viewer (dev only) → per-circle → environment → default.
The server always re-resolves authoritative flags from env + DO; client flags
only affect that viewer's view.

**This directly answers the Join-flow choice.** `JOIN_FLOW` is a flag with values
`"chair"` (design A — *Pull up a chair*, the saved-seat screen) and `"arch"`
(design B — *Knock at the arch*). Both get built as components; the flag picks
which onboarding renders. **Recommended default: `"chair"` (A)** — lower friction,
and the "Mara saved you a seat" beat is the warmest moment in the set — with
`"arch"` (B) enabled in staging so you can live-compare before deciding. (You
asked to see B or A rather than C; this ships both and lets the flag decide.)

For infra-level canarying, `cf workers deployments create` can split traffic
between two deployed versions — a second, coarser rollout lever on top of flags.

## 6. Environments & deploy (Cloudflare, via `cf`)

Two environments, each with its **own** DO namespace, D1 database, and R2 bucket,
so staging can never touch production data:

```toml
# cloudflare.config.ts (wrangler-wire-compatible; cf reads it)
name = "chapter"
main = "./crates/worker/build/worker/shim.mjs"   # worker-build output
compatibility_date = "2026-12-10"

[build]
command = "worker-build --release"                # Rust → wasm, via cf dev/deploy

[[durable_objects.bindings]]
name = "CIRCLE"; class_name = "CircleRoom"
[[migrations]]
tag = "v1"; new_sqlite_classes = ["CircleRoom"]

[[d1_databases]]
binding = "DB"; database_name = "chapter"; database_id = "<prod-id>"
[[r2_buckets]]
binding = "MEDIA"; bucket_name = "chapter-media"

[vars]
JOIN_FLOW = "chair"
WORLD_MAP = "on"

[env.staging]
name = "chapter-staging"
[env.staging.vars]
JOIN_FLOW = "arch"          # live-compare B against prod's A
[[env.staging.d1_databases]]
binding = "DB"; database_name = "chapter-staging"; database_id = "<staging-id>"
[[env.staging.r2_buckets]]
binding = "MEDIA"; bucket_name = "chapter-media-staging"

[env.production]
name = "chapter"
```

Deploy & dev commands (cf only — **not** wrangler):

```sh
cargo install worker-build            # one-time
cf deploy --env staging               # push to staging
cf deploy --env production            # push to prod (or default env)
cf previews deploy                    # ephemeral preview of a branch/PR
cf workers deployments create         # gradual rollout / version split
cf d1 migrations apply --env staging  # run D1 migrations (wire-compatible)
```

**Local dev:** `cf dev` runs the Rust Worker + DO in the local workerd runtime
(it invokes the `build.command`, i.e. `worker-build`) and serves assets — the
same `pnpm dev` entrypoint you have now. For Svelte HMR, run `vite dev` for the
web package pointed at `cf dev`'s `/api`. (The Cloudflare *Vite plugin* used in
v1 is for JS/TS Workers and won't drive a Rust Worker, so dev splits into
"run the worker" + "run the frontend" — a small DX change.)

> Note on auth: everything above stays on Cloudflare. If you later add accounts
> (the one thing you flagged as maybe needing more than CF), the likely home is
> an external identity provider or D1-backed sessions; it doesn't change this
> architecture, it adds a layer in `worker`.

## 7. Migration plan (strangler — each phase ships)

The app keeps running throughout; we replace it from the inside out.

- **Phase 0 — Scaffold.** Create the Cargo + pnpm workspace, empty `core`,
  `worker`, keep v1 running. Install `worker-build`. No behaviour change.
- **Phase 1 — Port the core.** Translate `shared/state.js` → `crates/core`,
  port the state tests to `cargo test`. Nothing wired yet; prove parity against
  the JS tests.
- **Phase 2 — Rust Worker + DO.** Reimplement `worker/room.js` + `protocol.js` in
  workers-rs over `core`, including hibernatable WebSockets. Run it behind
  **staging** with its own DO namespace. Diff behaviour against v1.
- **Phase 3 — Type generation.** Wire **ts-rs** to emit
  `web/src/lib/generated/types.ts` from `core`; introduce the typed command
  client in the existing frontend (incremental — it can talk to the Rust worker).
- **Phase 4 — De-string the UI.** Replace `app.js` sheets/menus with Svelte
  components, starting with the new design's **Room (Now/Notes)**, then Composer,
  Plan, World. Delete `innerHTML` paths as they're replaced.
- **Phase 5 — D1 + R2.** Add the D1 read model (churches, topic FTS, world map)
  and move media to R2. Ship the World view on real data.
- **Phase 6 — Mobile.** Decide the mobile target (Tauri 2 vs bare UniFFI), then
  stand it up on the shared `core` (and, if Tauri, the shared `web`).
- **Cutover.** Point production at the Rust worker; retire the JS Worker/DO.
  SQLite DO storage format is designed to carry over (same `notebook` shape).

## 8. What stays the same (don't rebuild these)

The security model (per-browser credential, SHA-256 secret hash, rate limits,
strict validation, `safe_url`, size caps), the DO-per-circle + hibernation
pattern, the Atom feed + edit-history features, the public-domain Bible bundle,
and the whole visual design language. The rebuild is about *structure*, not
re-litigating product decisions.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| workers-rs WebSocket **hibernation** ergonomics in Rust are less trodden than JS | Phase 2 is isolated on staging; if it fights us, fall back to a *thin JS DO shell* that calls the WASM `core` (keeps hibernation in proven JS, still one Rust core). |
| `cf dev` DX for a Rust worker (no Vite-plugin integration) | Split dev (`cf dev` + `vite dev`); document it. Lower-risk hybrid above also restores the Vite-plugin path. |
| Rust/WASM bundle size & cold starts | `core` is pure logic (small); measure in Phase 2; `worker-build --release` + `wasm-opt`. |
| Generated types drifting from client code | **ts-rs** chosen; the generated `types.ts` is checked in and diffed in CI, so drift fails the build. |
| D1 as a second source of truth | D1 is strictly a *read model* projected from DOs; never authoritative for a room. |

## 10. Decisions

Settled (2026-12-10):

- **Worker — full workers-rs, with a fallback.** Build the Router + `CircleRoom`
  DO entirely in Rust over `core`. If WebSocket hibernation or `cf dev` DX fights
  us in Phase 2, drop to the hybrid (thin JS DO shell calling the WASM core); the
  core stays identical either way.
- **Type-gen — ts-rs.** Derive `ts_rs::TS` on core types; emit a checked-in
  `web/src/lib/generated/types.ts`, diffed in CI.
- **Mobile — deferred.** Candidates: Tauri 2 (reuses Svelte + core) or bare
  UniFFI. Core/worker/web are built to keep this open; revisit at Phase 6.
- **Join default — flag `JOIN_FLOW`.** Prod default `"chair"` (design A); staging
  runs `"arch"` (design B) to compare. Both components built.

Still to confirm:

- **One D1 + one R2 per environment** (staging fully isolated from prod) — assumed
  yes; say if you'd rather share one.
