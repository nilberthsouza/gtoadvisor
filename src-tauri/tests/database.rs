use gtoadvisor_lib::database::{Database, DatabaseError, SCHEMA_VERSION};
use rusqlite::Connection;

fn temp() -> (tempfile::TempDir, std::path::PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("nested").join("test.db");
    (dir, path)
}

fn memory() -> Database {
    Database::open_in_memory().unwrap()
}

fn insert_solution(c: &Connection, id: &str, origin: &str, class: &str) -> rusqlite::Result<usize> {
    c.execute(
        "INSERT INTO solutions (id, name, origin, classification, metadata_json)
         VALUES (?1, ?1, ?2, ?3, ?4)",
        [
            id,
            origin,
            class,
            // Required for AI strategies, harmless for the others.
            r#"{"generation":{"generated_at":"2026-12-08","configuration":{}}}"#,
        ],
    )
}

#[test]
fn creates_the_file_and_applies_migrations() {
    let (_dir, path) = temp();
    let db = Database::open(&path).unwrap();
    let status = db.status().unwrap();
    assert!(path.exists());
    assert_eq!(status.schema_version, SCHEMA_VERSION);
    assert!(status.integrity_ok);

    let mut stmt = db
        .connection()
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .unwrap();
    let tables: Vec<String> = stmt
        .query_map([], |r| r.get(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();
    assert_eq!(
        tables,
        [
            "drill_tags",
            "drills",
            "favorites",
            "range_actions",
            "range_hands",
            "ranges",
            "settings",
            "simulation_jobs",
            "simulation_results",
            "solutions",
            "tags",
            "training_decisions",
            "training_sessions"
        ]
    );
}

#[test]
fn data_persists_after_reopening() {
    let (_dir, path) = temp();
    {
        let db = Database::open(&path).unwrap();
        db.connection()
            .execute(
                "INSERT INTO settings (key, value) VALUES ('theme', '\"dark\"')",
                [],
            )
            .unwrap();
    }
    let db = Database::open(&path).unwrap();
    let value: String = db
        .connection()
        .query_row("SELECT value FROM settings WHERE key = 'theme'", [], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(value, "\"dark\"");
    assert_eq!(db.status().unwrap().schema_version, SCHEMA_VERSION);
}

#[test]
fn refuses_a_database_from_a_newer_version() {
    let (_dir, path) = temp();
    drop(Database::open(&path).unwrap());
    let raw = Connection::open(&path).unwrap();
    raw.pragma_update(None, "user_version", SCHEMA_VERSION + 1)
        .unwrap();
    drop(raw);
    assert!(matches!(
        Database::open(&path),
        Err(DatabaseError::NewerSchema { .. })
    ));
}

#[test]
fn enforces_foreign_keys() {
    let db = memory();
    let result = db
        .connection()
        .execute("INSERT INTO favorites (solution_id) VALUES ('missing')", []);
    assert!(result.is_err());
}

#[test]
fn accepts_only_legal_provenance_pairs() {
    let db = memory();
    let c = db.connection();
    insert_solution(c, "a", "ai_generated", "heuristic").unwrap();
    insert_solution(c, "b", "local_simulation", "solver_output").unwrap();
    insert_solution(c, "c", "local_simulation", "statistical_estimate").unwrap();
    assert!(insert_solution(c, "d", "ai_generated", "solver_output").is_err());
    assert!(insert_solution(c, "e", "user_created", "solver_output").is_err());
}

#[test]
fn rejects_frequencies_outside_zero_to_one() {
    let db = memory();
    let c = db.connection();
    c.execute_batch(
        "INSERT INTO ranges (id, name, origin, classification)
           VALUES ('r', 'r', 'user_created', 'custom_strategy');
         INSERT INTO range_hands (range_id, hand) VALUES ('r', 'AKs');",
    )
    .unwrap();
    let insert = |action: &str, frequency: f64| {
        c.execute(
            "INSERT INTO range_actions (range_id, hand, action, frequency) VALUES ('r', 'AKs', ?1, ?2)",
            rusqlite::params![action, frequency],
        )
    };
    insert("fold", 0.0).unwrap();
    insert("raise", 1.0).unwrap();
    assert!(insert("call", 1.01).is_err());
    assert!(insert("check", -0.1).is_err());
}

#[test]
fn session_history_survives_drill_changes() {
    let db = memory();
    let c = db.connection();
    c.execute_batch(
        "INSERT INTO drills (id, name, format, configuration_json) VALUES ('d', 'd', 'cash', '{\"v\":1}');
         INSERT INTO training_sessions (id, drill_id, configuration_snapshot) VALUES ('s', 'd', '{\"v\":1}');",
    )
    .unwrap();
    assert!(c
        .execute(
            "UPDATE training_sessions SET configuration_snapshot = '{}' WHERE id = 's'",
            []
        )
        .is_err());
    c.execute("DELETE FROM drills WHERE id = 'd'", []).unwrap();
    let (drill, snapshot): (Option<String>, String) = c
        .query_row(
            "SELECT drill_id, configuration_snapshot FROM training_sessions WHERE id = 's'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    assert_eq!(drill, None);
    assert_eq!(snapshot, "{\"v\":1}");
}
