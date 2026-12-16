use std::path::Path;

use gtoadvisor_lib::engine::{engine_path, run_engine, EngineError};

#[test]
fn says_so_when_the_engine_cannot_be_started() {
    let error = run_engine(Path::new("definitely-not-an-engine-binary"), "{}").unwrap_err();
    assert!(matches!(error, EngineError::Spawn(_)));
    assert!(error.to_string().contains("cannot start the engine"));
}

#[test]
fn defaults_to_the_engine_on_the_path() {
    if std::env::var_os("GTOADVISOR_ENGINE").is_none() {
        assert_eq!(engine_path(), Path::new("gtoadvisor-engine"));
    }
}

/// Runs the real engine when `GTOADVISOR_ENGINE` points at a build of it; skipped otherwise.
#[test]
fn reads_the_messages_of_a_real_engine() {
    let Some(program) = std::env::var_os("GTOADVISOR_ENGINE") else {
        return;
    };
    let request = include_str!("../../tests/fixtures/engine/solve.postflop.dry_run.request.json");
    let lines = run_engine(Path::new(&program), request).unwrap();
    let first: serde_json::Value = serde_json::from_str(&lines[0]).unwrap();
    assert_eq!(
        first["schema_version"].as_str().unwrap().split('.').next(),
        Some("1")
    );
    assert_eq!(first["type"], "estimate");
}
