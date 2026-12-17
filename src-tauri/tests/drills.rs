use gtoadvisor_lib::database::Database;
use gtoadvisor_lib::drills::{NewDrill, Tag};
use gtoadvisor_lib::training::NewTrainingSession;
use serde_json::json;

fn drill(id: &str, tags: &[(&str, &str)]) -> NewDrill {
    NewDrill {
        id: id.into(),
        name: id.to_uppercase(),
        description: String::new(),
        format: "sample".into(),
        configuration: json!({"version": 1, "spot": "sample", "rng": "off", "seed": null}),
        tags: tags
            .iter()
            .map(|(name, color)| Tag {
                name: (*name).into(),
                color: (*color).into(),
            })
            .collect(),
    }
}

fn ids(db: &Database) -> Vec<String> {
    db.list_drills()
        .unwrap()
        .into_iter()
        .map(|d| d.id)
        .collect()
}

#[test]
fn saves_updates_reorders_and_deletes() {
    let db = Database::open_in_memory().unwrap();
    db.save_drills(&[
        drill("a", &[("River", "red")]),
        drill("b", &[("river", "blue")]),
    ])
    .unwrap();
    let stored = db.list_drills().unwrap();
    assert_eq!(stored[0].tags, stored[1].tags, "one tag, whatever its case");
    assert_eq!(stored[0].tags[0].color, "blue");

    db.save_drills(&[drill("a", &[])]).unwrap();
    assert_eq!(ids(&db), ["a", "b"], "an update keeps the position");
    db.reorder_drills(&["b".into(), "a".into()]).unwrap();
    assert_eq!(ids(&db), ["b", "a"]);
    db.delete_drill("b").unwrap();
    assert_eq!(ids(&db), ["a"]);
}

#[test]
fn a_deleted_drill_keeps_its_sessions() {
    let db = Database::open_in_memory().unwrap();
    db.save_drills(&[drill("a", &[])]).unwrap();
    for (id, drill_id) in [("s1", "a"), ("s2", "gone")] {
        db.start_training_session(&NewTrainingSession {
            id: id.into(),
            configuration: json!({"seed": 1}),
            drill_id: Some(drill_id.into()),
        })
        .unwrap();
    }
    db.delete_drill("a").unwrap();
    let sessions: i64 = db
        .connection()
        .query_row("SELECT count(*) FROM training_sessions", [], |r| r.get(0))
        .unwrap();
    assert_eq!(sessions, 2);
}

#[test]
fn backs_up_and_restores() {
    let folder = tempfile::tempdir().unwrap();
    let mut db = Database::open(&folder.path().join("app.db")).unwrap();
    db.save_drills(&[drill("a", &[])]).unwrap();
    let backup = folder.path().join("copy.db");
    db.backup_to(&backup).unwrap();
    assert!(db.backup_to(&backup).is_err(), "never overwrites");

    db.delete_drill("a").unwrap();
    db.restore_from(&backup).unwrap();
    assert_eq!(ids(&db), ["a"]);
    assert!(folder.path().join("app.db.before-restore").exists());
}

#[test]
fn refuses_a_file_that_is_not_a_backup() {
    let folder = tempfile::tempdir().unwrap();
    let mut db = Database::open(&folder.path().join("app.db")).unwrap();
    db.save_drills(&[drill("a", &[])]).unwrap();
    let other = folder.path().join("other.db");
    std::fs::write(&other, "not a database").unwrap();
    assert!(db.restore_from(&other).is_err());
    assert_eq!(ids(&db), ["a"]);
}
