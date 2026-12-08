use gtoadvisor_lib::database::{Database, SCHEMA_VERSION};
use rusqlite::Connection;

const VERSION_1: &str = include_str!("../migrations/0001_initial.sql");

const AI_METADATA: &str =
    r#"{"generation":{"generated_at":"2026-12-08T00:00:00Z","configuration":{"prompt":"x"}}}"#;

fn memory() -> Database {
    Database::open_in_memory().unwrap()
}

/// Inserts a local simulation with the given state; `metadata` is JSON.
fn insert_simulation(
    c: &Connection,
    id: &str,
    class: &str,
    status: &str,
    convergence: &str,
    metadata: &str,
) -> rusqlite::Result<usize> {
    c.execute(
        "INSERT INTO solutions (id, name, origin, classification, status, convergence, metadata_json)
         VALUES (?1, ?1, 'local_simulation', ?2, ?3, ?4, ?5)",
        [id, class, status, convergence, metadata],
    )
}

#[test]
fn upgrades_a_version_1_database_and_keeps_its_rows() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("old.db");
    let old = Connection::open(&path).unwrap();
    old.execute_batch(VERSION_1).unwrap();
    old.execute(
        "INSERT INTO solutions (id, name, origin, classification)
         VALUES ('s', 'old', 'user_created', 'custom_strategy')",
        [],
    )
    .unwrap();
    old.pragma_update(None, "user_version", 1).unwrap();
    drop(old);

    let db = Database::open(&path).unwrap();
    assert_eq!(db.status().unwrap().schema_version, SCHEMA_VERSION);
    let (name, game, sample): (String, Option<String>, bool) = db
        .connection()
        .query_row(
            "SELECT name, game_type, is_sample FROM solutions WHERE id = 's'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .unwrap();
    assert_eq!(name, "old");
    assert_eq!(game, None); // unknown, not a default
    assert!(!sample);
}

#[test]
fn stores_filter_attributes_and_rejects_impossible_values() {
    let db = memory();
    let c = db.connection();
    c.execute(
        "INSERT INTO solutions (id, name, origin, classification, game_type, table_size, stack_bb,
           rake_percent, rake_cap_bb, open_size_bb, preflop_sizes_json, postflop_sizes_json,
           cold_call, cash_drop)
         VALUES ('s', 's', 'user_created', 'custom_strategy', 'cash', 6, 100, 5, 3, 2.5,
           '[7.5,22]', '[33,75]', 1, 0)",
        [],
    )
    .unwrap();
    for assignment in [
        "game_type = 'bingo'",
        "table_size = 1",
        "stack_bb = 0",
        "rake_percent = 101",
        "rake_cap_bb = -1",
        "open_size_bb = 0",
        "preflop_sizes_json = '{}'",
        "postflop_sizes_json = 'x'",
        "cold_call = 2",
        "cash_drop = 2",
    ] {
        let result = c.execute(&format!("UPDATE solutions SET {assignment}"), []);
        assert!(result.is_err(), "accepted {assignment}");
    }
}

#[test]
fn allows_converged_only_for_completed_solver_output_with_diagnostics() {
    let db = memory();
    let c = db.connection();
    let ok = r#"{"convergence_metrics":{"exploitability":0.2}}"#;
    insert_simulation(c, "a", "solver_output", "completed", "converged", ok).unwrap();

    let refused = [
        ("solver_output", "partial", ok),
        ("statistical_estimate", "completed", ok),
        ("solver_output", "completed", "{}"),
        (
            "solver_output",
            "completed",
            r#"{"convergence_metrics":{}}"#,
        ),
    ];
    for (i, (class, status, metadata)) in refused.into_iter().enumerate() {
        let id = format!("r{i}");
        let result = insert_simulation(c, &id, class, status, "converged", metadata);
        assert!(result.is_err(), "accepted {class} {status} {metadata}");
    }
    assert!(c
        .execute("UPDATE solutions SET status = 'partial' WHERE id = 'a'", [])
        .is_err());
}

#[test]
fn requires_generation_details_for_ai_strategies() {
    let db = memory();
    let c = db.connection();
    let insert = |id: &str, metadata: &str| {
        c.execute(
            "INSERT INTO solutions (id, name, origin, classification, metadata_json)
             VALUES (?1, ?1, 'ai_generated', 'heuristic', ?2)",
            [id, metadata],
        )
    };
    insert("a", AI_METADATA).unwrap();
    assert!(insert("b", "{}").is_err());
    assert!(insert("c", r#"{"generation":{"generated_at":"2026-12-08"}}"#).is_err());
    assert!(c
        .execute(
            "UPDATE solutions SET metadata_json = '{}' WHERE id = 'a'",
            []
        )
        .is_err());
}
