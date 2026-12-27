<p align="center"><img src="docs/logo.svg" width="96" alt=""></p>
<h1 align="center">Chapter</h1>
<p align="center">A shared notebook for Bible studies, house groups and good questions.</p>
<p align="center">
  <a href="https://github.com/bohat-y/chapter/actions/workflows/ci.yml"><img src="https://github.com/bohat-y/chapter/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://chapter-council.bohatyrr.workers.dev"><img src="https://img.shields.io/website?url=https%3A%2F%2Fchapter-council.bohatyrr.workers.dev%2Fapi%2Fhealth&label=live" alt="Live site"></a>
  <img src="https://img.shields.io/github/package-json/v/bohat-y/chapter/main?label=version" alt="Version">
</p>

Chapter is for people who meet to talk about the Bible, faith and life: a Bible study, a house group, or friends who stay at the table after dinner. You open your group's link on your phone, pick a figure like C. S. Lewis, Augustine or Monica, and sit down at the same table as everyone else. The question of the evening stays on top. What each of you writes appears for all of you while you talk, and it is still there next week. There is no account to make and nothing to install.

- Notes, questions, prayers, photos and drawings, with Bible verses that open where you write them
- A calendar for gatherings, with who is coming
- Past gatherings kept as books in a small library
- A shared screen for the room, and export of everything you wrote

[All features](docs/features.md)

## Requirements

- [Node.js](https://nodejs.org) 26.12 or newer (22.23+ and 24.22+ work too)
- [pnpm](https://pnpm.io/installation) 10
- A free [Cloudflare](https://dash.cloudflare.com/sign-up) account, only to put it online or to use the AI features

## Quickstart

```sh
git clone https://github.com/bohat-y/chapter.git
cd chapter
pnpm install
pnpm dev
```

Open http://127.0.0.1:4174. You land in an example group, and **Start your own** gives you an empty one.

| | |
| --- | --- |
| `pnpm dev:phone` | the same, also for phones on your Wi-Fi |
| `pnpm check` | tests, build and a run of the finished server |
| `pnpm run release` | puts what is on the test site live |
| `pnpm dashboard` | use, errors and storage on one page |

## Built with

[Svelte](https://svelte.dev) and [Vite](https://vite.dev) for the app. [Cloudflare Workers](https://developers.cloudflare.com/workers/) and one [Durable Object](https://developers.cloudflare.com/durable-objects/) per group for everything behind it.

## More

- [Getting started](docs/getting-started.md): on your phone, and your own copy online
- [Running it](docs/operations.md): deploys, limits, storage and statistics
- [Contributing](CONTRIBUTING.md): where things are, and what to check first
