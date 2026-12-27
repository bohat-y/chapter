# Contributing

Start with [Getting started](docs/getting-started.md). For anything bigger than a small fix, open an issue first so we can agree on it.

## Before a pull request

```sh
pnpm check
```

This looks at the formatting, runs the unit tests, builds the app and tests the finished server. CI does the same on every pull request, and more with Google Chrome (see [Tests](#tests)).

- Start from `staging`, in a branch called `feat/…` or `hotfix/…`, and open the pull request against `staging`. It is the test site. `main` is what is live, and only a [release](docs/operations.md#releasing) moves it.
- `pnpm format` formats everything, so nobody has to think about it.
- If people will notice it, say so under **Next** in [CHANGELOG.md](CHANGELOG.md).
- Keep commits small, with a short message that says what changed: `gatherings: month calendar`.
- Try it on a phone (`pnpm dev:phone`). Most people use Chapter there.

## Where things are

| | |
| --- | --- |
| `src` | the app, in Svelte. `App.svelte` is where it starts, `settings` has one file for each page of Settings |
| `src/styles` | the styles, one file for each part of the app. `index.css` puts them in order |
| `src/links.js` | addresses outside the app: Telegram, email, sponsor. An empty one shows as "Soon" |
| `privacy.html`, `terms.html` | the two legal pages, at `/privacy` and `/terms` |
| `shared/state.js` | the rules: every change to a notebook goes through here |
| `worker` | the server: groups, photos, limits, AI, feeds |
| `tests` | see [Tests](#tests) |
| `scripts` | what the `pnpm` commands run, and what makes the Bible, the globe and the shadows on the figures |
| `crates` | a first step towards native apps, not used by anything yet |
| `docs` | [features](docs/features.md), [running it](docs/operations.md), [dashboard](docs/dashboard.md), [architecture plan](docs/architecture.md) |

## Design

- Simple first. A new person should be able to join and write without being told how.
- Phone first, and nothing in two places.
- Say "group" and "gathering". Buttons look like buttons.
- Two typefaces: Fraunces for titles, DM Sans for the rest.
- Every animation respects reduced motion.

## Tests

| | |
| --- | --- |
| `pnpm test` | `tests/unit`: the rules and everything else that needs no server, in half a second |
| `pnpm run test:server` | `tests/server`: the finished Worker in Cloudflare's runtime, on your computer. First `pnpm run build` |
| `pnpm run test:notebooks` | writes a notebook with the live version and opens it in yours |
| `pnpm run test:update` | opens the app while a new version arrives |
| `pnpm run test:site <address>` | visits a finished site with a computer and a phone |

The last three are in `tests/browser` and need Google Chrome.

A test says in its name what people can count on: "what you delete can come back". It makes everything it needs, so that it also works alone. For the rules, start with `notebook()` in `tests/unit/notebook.js`; for the server, with `begin()` in `tests/server/harness.js`.

With the app running, `node scripts/shoot.mjs` takes pictures of groups with one to six people, for phone and computer, and `node scripts/share-picture.mjs` draws the picture that messengers show under a link.
