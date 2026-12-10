//! chapter-worker — the Cloudflare Worker + CircleRoom Durable Object.
//!
//! Phase 2 implements the router and the hibernatable-WebSocket DO here with
//! workers-rs, over `chapter_core`. Empty until then; v1's JS worker in
//! `worker/` keeps serving in the meantime.

// Wiring check: the worker depends on the shared core.
pub use chapter_core;
