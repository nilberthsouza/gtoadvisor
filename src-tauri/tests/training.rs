use gtoadvisor_lib::database::Database;
use gtoadvisor_lib::training::{NewTrainingSession, TrainingDecision};
use serde_json::json;

fn session(id: &str) -> NewTrainingSession {
    NewTrainingSession {
        id: id.into(),
        configuration: json!({"seed": 42, "rng": "off", "spot": "BTN vs CO"}),
        drill_id: None,
    }
}

fn decision(id: &str, session: &str, hand: i64, branch: i64, sequence: i64) -> TrainingDecision {
    TrainingDecision {
        id: id.into(),
        session_id: session.into(),
        hand_number: hand,
        branch,
        sequence,
        hand: "AsKd".into(),
        position: "BTN".into(),
        street: "flop".into(),
        board: "2c7d9h".into(),
        node_path: "flop:villain:check".into(),
        selected_action: "bet4".into(),
        reference_strategy: json!({"label": "Sample tree", "origin": "sample"}),
        correctness: "good".into(),
        score: Some(0.8),
        metadata: json!({"pot": 6.5, "roll": 0.31}),
    }
}

#[test]
fn starts_a_session_and_resumes_it_with_its_decisions() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("s1")).unwrap();
    db.record_training_decision(&decision("d1", "s1", 1, 0, 0))
        .unwrap();
    db.record_training_decision(&decision("d2", "s1", 2, 0, 0))
        .unwrap();
    let open = db.open_training_session().unwrap().unwrap();
    assert_eq!(open.id, "s1");
    assert_eq!(open.configuration["seed"], 42);
    assert_eq!(open.total_hands, 2);
    assert_eq!(open.decisions.len(), 2);
    assert_eq!(open.decisions[1].hand_number, 2);
    assert_eq!(open.decisions[0].metadata["roll"], 0.31);
}

#[test]
fn has_nothing_to_resume_once_the_session_is_finished() {
    let db = Database::open_in_memory().unwrap();
    assert!(db.open_training_session().unwrap().is_none());
    db.start_training_session(&session("s1")).unwrap();
    db.finish_training_session("s1").unwrap();
    assert!(db.open_training_session().unwrap().is_none());
}

#[test]
fn resumes_the_newest_unfinished_session() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("old")).unwrap();
    db.start_training_session(&session("new")).unwrap();
    assert_eq!(db.open_training_session().unwrap().unwrap().id, "new");
}

#[test]
fn orders_decisions_by_hand_branch_and_sequence() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("s1")).unwrap();
    db.record_training_decision(&decision("c", "s1", 1, 1, 0))
        .unwrap();
    db.record_training_decision(&decision("b", "s1", 1, 0, 1))
        .unwrap();
    db.record_training_decision(&decision("a", "s1", 1, 0, 0))
        .unwrap();
    let ids: Vec<_> = db
        .open_training_session()
        .unwrap()
        .unwrap()
        .decisions
        .into_iter()
        .map(|d| d.id)
        .collect();
    assert_eq!(ids, ["a", "b", "c"]);
}

#[test]
fn keeps_the_configuration_snapshot_immutable() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("s1")).unwrap();
    let result = db.connection().execute(
        "UPDATE training_sessions SET configuration_snapshot = '{}' WHERE id = 's1'",
        [],
    );
    assert!(result.is_err());
}

#[test]
fn never_rewrites_a_decision() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("s1")).unwrap();
    db.record_training_decision(&decision("d1", "s1", 1, 0, 0))
        .unwrap();
    let result = db.connection().execute(
        "UPDATE training_decisions SET selected_action = 'fold' WHERE id = 'd1'",
        [],
    );
    assert!(result.is_err());
}

#[test]
fn refuses_decisions_for_an_unknown_or_finished_session() {
    let db = Database::open_in_memory().unwrap();
    assert!(db
        .record_training_decision(&decision("d1", "nope", 1, 0, 0))
        .is_err());
    db.start_training_session(&session("s1")).unwrap();
    db.finish_training_session("s1").unwrap();
    assert!(db
        .record_training_decision(&decision("d2", "s1", 1, 0, 0))
        .is_err());
}

#[test]
fn refuses_a_score_out_of_range_and_a_repeated_session_id() {
    let db = Database::open_in_memory().unwrap();
    db.start_training_session(&session("s1")).unwrap();
    assert!(db.start_training_session(&session("s1")).is_err());
    let mut bad = decision("d1", "s1", 1, 0, 0);
    bad.score = Some(1.5);
    assert!(db.record_training_decision(&bad).is_err());
}
