# Automatic note updates — 12 November 2026

Incoming WebSocket states now apply automatically. The previous new-notes button, handler and styling are removed. Active pointer gestures still defer updates, with the latest state applied automatically on release. Rendering preserves the visible note while reading further down, including a guarded follow-up after verse hydration. A reader at the top stays at the top. Composer drafts remain untouched.

Original files are stored here; after/ and changes.patch record this revision for selective rollback without overwriting later work. Earlier gesture and column checkpoints remain available.

Validation: npm run check passed (syntax, 11 state tests, production build). Playwright MCP used two isolated browser sessions: posting through one session’s composer appeared automatically in the other without clicking or refreshing. Top-of-page position remained zero, the scrolled reader’s anchor stayed within one pixel, and an unsent composer draft survived an incoming update. Incoming notes during a held-card gesture appeared automatically on release without replacing the held card. Test room: live-review-20261112. Network configuration was not changed.
