use gtoadvisor_lib::database::{Database, SCHEMA_VERSION};
use gtoadvisor_lib::ranges::NewRange;
use rusqlite::Connection;
use serde_json::{json, Value};

const STORED: &str = include_str!("../../tests/fixtures/range.json");
const NEW: &str = include_str!("../../tests/fixtures/range-new.json");

fn new_range() -> NewRange {
    serde_json::from_str(NEW).unwrap()
}

fn count(db: &Database, table: &str) -> i64 {
    db.connection()
        .query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
        .unwrap()
}

#[test]
fn saves_and_lists_a_range_as_the_interface_expects() {
    let db = Database::open_in_memory().unwrap();
    db.save_range(&new_range()).unwrap();
    let listed = db.list_ranges().unwrap();
    let expected: Value = serde_json::from_str(STORED).unwrap();
    assert_eq!(serde_json::to_value(&listed).unwrap(), json!([expected]));
}

#[test]
fn keeps_an_unspecified_spot_unspecified() {
    let db = Database::open_in_memory().unwrap();
    let mut range = new_range();
    range.position = None;
    range.stack_bb = None;
    db.save_range(&range).unwrap();
    let listed = serde_json::to_value(db.list_ranges().unwrap()).unwrap();
    assert_eq!(listed[0]["position"], Value::Null);
    assert_eq!(listed[0]["stackBb"], Value::Null);
}

#[test]
fn saves_nothing_when_part_of_a_range_is_refused() {
    let db = Database::open_in_memory().unwrap();
    let mut range = new_range();
    range
        .hands
        .get_mut("AA")
        .unwrap()
        .insert("fold".into(), 2.0);
    assert!(db.save_range(&range).is_err());
    for table in ["ranges", "range_hands", "range_actions"] {
        assert_eq!(count(&db, table), 0, "{table}");
    }

    let mut range = new_range();
    range.position = Some("DEALER".into());
    assert!(db.save_range(&range).is_err());
}

#[test]
fn saves_a_range_built_by_the_user_as_a_custom_strategy() {
    let db = Database::open_in_memory().unwrap();
    let mut range = new_range();
    range.origin = "user_created".into();
    db.save_range(&range).unwrap();
    let listed = serde_json::to_value(db.list_ranges().unwrap()).unwrap();
    assert_eq!(listed[0]["origin"], "user_created");
    assert_eq!(listed[0]["classification"], "custom_strategy");
}

#[test]
fn refuses_an_origin_that_cannot_be_saved_here() {
    let db = Database::open_in_memory().unwrap();
    let mut range = new_range();
    range.origin = "ai_generated".into();
    assert!(db.save_range(&range).is_err());
    assert_eq!(count(&db, "ranges"), 0);
}

#[test]
fn refuses_a_repeated_id() {
    let db = Database::open_in_memory().unwrap();
    db.save_range(&new_range()).unwrap();
    assert!(db.save_range(&new_range()).is_err());
    assert_eq!(count(&db, "ranges"), 1);
}

#[test]
fn deletes_a_range_with_its_rows() {
    let db = Database::open_in_memory().unwrap();
    db.save_range(&new_range()).unwrap();
    db.delete_range("r1").unwrap();
    for table in ["ranges", "range_hands", "range_actions"] {
        assert_eq!(count(&db, table), 0, "{table}");
    }
    db.delete_range("r1").unwrap();
}

#[test]
fn upgrades_a_version_2_database_and_keeps_its_ranges() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("old.db");
    let old = Connection::open(&path).unwrap();
    old.execute_batch(include_str!("../migrations/0001_initial.sql"))
        .unwrap();
    old.execute_batch(include_str!("../migrations/0002_solution_attributes.sql"))
        .unwrap();
    old.execute(
        "INSERT INTO ranges (id, name, origin, classification)
         VALUES ('old', 'old', 'user_created', 'custom_strategy')",
        [],
    )
    .unwrap();
    old.pragma_update(None, "user_version", 2).unwrap();
    drop(old);

    let db = Database::open(&path).unwrap();
    assert_eq!(db.status().unwrap().schema_version, SCHEMA_VERSION);
    assert_eq!(count(&db, "ranges"), 1);
}

#[test]
fn requires_generation_details_for_ai_ranges() {
    let db = Database::open_in_memory().unwrap();
    let insert = |id: &str, metadata: &str| {
        db.connection().execute(
            "INSERT INTO ranges (id, name, origin, classification, metadata_json)
             VALUES (?1, ?1, 'ai_generated', 'heuristic', ?2)",
            [id, metadata],
        )
    };
    let complete = r#"{"generation":{"generated_at":"2026-12-08","configuration":{}}}"#;
    insert("a", complete).unwrap();
    assert!(insert("b", "{}").is_err());
    assert!(db
        .connection()
        .execute("UPDATE ranges SET metadata_json = '{}' WHERE id = 'a'", [])
        .is_err());
}

#[test]
fn overwrites_a_user_range_and_keeps_its_locks() {
    let db = Database::open_in_memory().unwrap();
    let mut range = new_range();
    range.origin = "user_created".into();
    db.save_range(&range).unwrap();

    range.name = "Renamed".into();
    range.hands.remove("72o");
    // One lock on a combo without data, one on a combo that has its own entry.
    range.hands.insert("AsAh".into(), range.hands["AA"].clone());
    range.locks = vec!["7s2h".into(), "AsAh".into()];
    db.update_range(&range).unwrap();

    let listed = db.list_ranges().unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].name, "Renamed");
    assert_eq!(listed[0].hands, range.hands);
    assert_eq!(listed[0].locks, range.locks);
}

#[test]
fn refuses_to_overwrite_an_imported_or_missing_range() {
    let db = Database::open_in_memory().unwrap();
    assert!(db.update_range(&new_range()).is_err());
    db.save_range(&new_range()).unwrap();
    let mut range = new_range();
    range.name = "Changed".into();
    assert!(db.update_range(&range).is_err());
    assert_ne!(db.list_ranges().unwrap()[0].name, "Changed");
}
