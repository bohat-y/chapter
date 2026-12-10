//! chapter-core — Chapter's pure domain (no I/O).
//!
//! A faithful port of `shared/state.js`: the `State`/`Note`/… types, the
//! `apply_command` reducer, validation, ordering and limits. No network or
//! storage. ts-rs type generation for the web client is added in Phase 3.

pub mod types;
pub mod reducer;

pub use reducer::{
    apply_command, create_state, normalize_drawing, ordered_notes, public_state, safe_url,
};
pub use types::*;
