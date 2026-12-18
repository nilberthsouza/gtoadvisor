use std::{ffi::OsString, fs, path::Path};

use gtoadvisor_lib::engine::{engine_path, find_engine, run_engine, EngineError};

fn put_engine(dir: &Path) -> std::path::PathBuf {
    fs::create_dir_all(dir).unwrap();
    let file = dir.join(format!("gtoadvisor-engine{}", std::env::consts::EXE_SUFFIX));
    fs::write(&file, "").unwrap();
    file
}

#[test]
fn finds_a_checkout_beside_the_app_sources() {
    let root = tempfile::tempdir().unwrap();
    let app = root.path().join("gtoadvisor/src-tauri/target/debug");
    assert_eq!(find_engine(Some(&app), None), None);
    let built = put_engine(&root.path().join("gtoadvisor-engine/target/release"));
    assert_eq!(find_engine(Some(&app), None), Some(built));
}

#[test]
fn prefers_the_engine_beside_the_app_then_the_path() {
    let root = tempfile::tempdir().unwrap();
    let app = root.path().join("app");
    let bin = root.path().join("bin");
    let search = OsString::from(bin.clone());
    let on_path = put_engine(&bin);
    assert_eq!(find_engine(Some(&app), Some(&search)), Some(on_path));
    let beside = put_engine(&app);
    assert_eq!(find_engine(Some(&app), Some(&search)), Some(beside));
}

#[test]
fn says_so_when_the_engine_cannot_be_started() {
    let error = run_engine(Path::new("definitely-not-an-engine-binary"), "{}").unwrap_err();
    assert!(matches!(error, EngineError::Spawn(_)));
    assert!(error.to_string().contains("cannot start the engine"));
}

#[test]
fn starts_the_engine_by_its_name_without_the_variable() {
    if std::env::var_os("GTOADVISOR_ENGINE").is_none() {
        assert_eq!(
            engine_path().file_stem(),
            Some("gtoadvisor-engine".as_ref())
        );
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
