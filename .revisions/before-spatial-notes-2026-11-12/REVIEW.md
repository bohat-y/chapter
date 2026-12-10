# Independent note columns — 12 November 2026

The six original files here are the accepted pickup/gesture version before independent columns. The `after/` directory and `changes.patch` record this revision. Compare later edits against `after/` when reverting; do not overwrite unrelated work. The earlier checkpoint remains available if a full return to the original Arrange implementation is requested.

Notes now retain a normalized horizontal column independently of reading order. First placement preserves the other visible columns. Later moves cannot overwrite other participants’ placements using a stale initial snapshot. New notes arrive at the top of an available column. Mobile list moves retain the desktop column metadata; two/three-column resizes map it to the available width. This is column-and-slot positioning, not arbitrary overlapping canvas coordinates.

Validation: `npm run check` passed on Node 24.22.3 (syntax, 11 tests, production build). Playwright MCP checked cross-column dragging, unchanged columns for unrelated cards, reload persistence, keyboard moves, dropping into an empty column, 1/2/3-column resizes, and Escape cancellation without a write. Chromium touch emulation checked mobile reordering without erasing saved columns. Physical phone testing is still pending.

Local review room: column-review-20261112. No production deployment. For phone access stop the local-only server and run `nvm use` then `npm run dev:phone` from chapter; use Invite’s QR code on the same Wi-Fi.
