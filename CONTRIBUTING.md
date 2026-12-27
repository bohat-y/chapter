# Contributing

Start with [Getting started](docs/getting-started.md). For anything bigger than a small fix, open an issue first so we can agree on it.

## Before a pull request

```sh
pnpm check
```

This runs the tests, builds the app and tries conflicting edits and a live connection against the finished Worker. CI runs the same on every pull request, and also opens a notebook from the live version in yours (`pnpm run test:notebooks`, with Google Chrome).

- Start from `staging`, in a branch called `feat/…` or `hotfix/…`, and open the pull request against `staging`. It is the test site. `main` is what is live, and only a [release](docs/operations.md#releasing) moves it.
- If people will notice it, say so under **Next** in [CHANGELOG.md](CHANGELOG.md).
- Keep commits small, with a short message that says what changed: `v3: month calendar for gatherings`.
- Try it on a phone (`pnpm dev:phone`). Most people use Chapter there.

## Where things are

| | |
| --- | --- |
| `src/v3` | the app, in Svelte |
| `src/v3/links.js` | addresses outside the app: Telegram, email, sponsor. An empty one shows as "Soon" |
| `privacy.html`, `terms.html` | the two legal pages, at `/privacy` and `/terms` |
| `shared/state.js` | the rules: every change to a notebook goes through here |
| `worker` | the server: groups, photos, limits, AI, feeds |
| `tests` | `*.test.js` run in Node, `*.runtime.js` in Cloudflare's runtime, `notebooks.mjs` and `site.mjs` in a browser |
| `docs` | [features](docs/features.md), [running it](docs/operations.md), [dashboard](docs/dashboard.md), [architecture plan](docs/architecture.md) |

## Design

- Simple first. A new person should be able to join and write without being told how.
- Phone first, and nothing in two places.
- Say "group" and "gathering". Buttons look like buttons.
- Two typefaces: Fraunces for titles, DM Sans for the rest.
- Every animation respects reduced motion.

## Looking closer

With the app running, these need [Playwright](https://playwright.dev) (see the top of each file):

- `node scripts/shoot.mjs` takes pictures for phone and computer.
- `node scripts/participants.mjs` makes groups of one to six people and takes a picture of each.
- `node scripts/profile.mjs` records performance traces and checks for leaks.
