//! chapter-core — Chapter's pure domain (no I/O).
//!
//! Phase 1 ports `shared/state.js` here: the `State`/`Command` types, the
//! `apply_command` reducer, validation, Bible-reference parsing, ordering and
//! limits. serde + ts_rs join at the port; dependency-free until then.

/// Crate version — a placeholder so the scaffold has something to assert on
/// before the Phase 1 port lands.
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    #[test]
    fn scaffold_builds() {
        assert!(!super::version().is_empty());
    }
}
