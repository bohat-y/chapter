# Note gesture revision — 12 November 2026

The original six files are stored at their relative paths in this directory. `manifest.json` records their SHA-256 hashes. `after/` and `after-manifest.json` record the completed revision; `changes.patch` contains the exact changes. When reverting, compare the current files to `after/` and preserve any later edits rather than blindly replacing files.

Changed: src/app.js, src/gestures.js, src/style.css, shared/state.js, tests/state.test.js, README.md.

Validation: `npm run check` passed with Node 24.22.3 (syntax checks, 9 state tests, production build). Playwright MCP exercised desktop dragging across columns and persistence after reload, click-to-read, Escape cancellation, keyboard moves, emulated touch hold/drag, native vertical scrolling, touch cancellation, swipe actions, immediate Delete and Undo, queued updates from another participant, and failed-save rollback. Touch testing used Chromium CDP touch input; physical iOS/Android devices have not been tested.

Browser test notes were created only in local room `gesture-review-20261112`. No production deployment or migration of existing notebook data was performed. Generated build output can be rebuilt after reverting source.
