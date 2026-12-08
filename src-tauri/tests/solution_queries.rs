use gtoadvisor_lib::database::Database;
use gtoadvisor_lib::solutions::{SolutionQuery, SolutionSort, SortField};
use serde_json::{json, Value};

const SUMMARY: &str = include_str!("../../tests/fixtures/solution-summary.json");
const QUERY: &str = include_str!("../../tests/fixtures/solution-query.json");

/// Three solutions: `s1` matches the shared fixture, `s2` differs in every attribute and
/// `s3` has no attributes at all.
fn library() -> Database {
    let db = Database::open_in_memory().unwrap();
    db.connection()
        .execute_batch(
            "INSERT INTO solutions (id, name, origin, classification, status, game_type, table_size,
               stack_bb, rake_percent, rake_cap_bb, open_size_bb, preflop_sizes_json,
               postflop_sizes_json, cold_call, created_at)
             VALUES ('s1', 'Button vs big blind', 'user_created', 'custom_strategy', 'completed',
               'cash', 6, 100, 5, 3, 2.5, '[7.5,22]', '[33,75]', 1, '2026-12-08T10:00:00.000Z');
             INSERT INTO solutions (id, name, origin, classification, status, game_type, table_size,
               stack_bb, rake_percent, open_size_bb, preflop_sizes_json, postflop_sizes_json,
               cold_call, cash_drop, created_at)
             VALUES ('s2', 'ante spot', 'local_simulation', 'statistical_estimate', 'partial', 'mtt', 9,
               20, 0, 2, '[5]', '[50]', 0, 1, '2026-12-09T10:00:00.000Z');
             INSERT INTO solutions (id, name, origin, classification, created_at)
             VALUES ('s3', 'Unspecified', 'imported', 'imported_reference', '2026-12-07T10:00:00.000Z');
             INSERT INTO favorites (solution_id) VALUES ('s1');",
        )
        .unwrap();
    db
}

fn ids(db: &Database, query: Value) -> Vec<String> {
    let query: SolutionQuery = serde_json::from_value(query).unwrap();
    db.list_solutions(&query)
        .unwrap()
        .into_iter()
        .map(|s| s.id)
        .collect()
}

#[test]
fn lists_everything_by_name_ignoring_case() {
    assert_eq!(ids(&library(), json!({})), ["s2", "s1", "s3"]);
}

#[test]
fn serializes_a_solution_as_the_interface_expects() {
    let db = library();
    let query: SolutionQuery = serde_json::from_str(QUERY).unwrap();
    let found = db.list_solutions(&query).unwrap();
    assert_eq!(found.len(), 1);
    let expected: Value = serde_json::from_str(SUMMARY).unwrap();
    assert_eq!(serde_json::to_value(&found[0]).unwrap(), expected);
}

#[test]
fn applies_each_filter_and_leaves_out_unknown_values() {
    let db = library();
    let cases = [
        (json!({"gameTypes": ["mtt"]}), vec!["s2"]),
        (json!({"gameTypes": ["mtt", "cash"]}), vec!["s2", "s1"]),
        (json!({"tableSizes": [9]}), vec!["s2"]),
        (json!({"stackBb": [100]}), vec!["s1"]),
        (json!({"rakePercent": [0]}), vec!["s2"]),
        (json!({"openSizeBb": [2]}), vec!["s2"]),
        (json!({"preflopSizes": [22]}), vec!["s1"]),
        (json!({"postflopSizes": [50, 75]}), vec!["s2", "s1"]),
        (json!({"statuses": ["draft"]}), vec!["s3"]),
        (json!({"origins": ["imported"]}), vec!["s3"]),
        (json!({"coldCall": false}), vec!["s2"]),
        (json!({"cashDrop": true}), vec!["s2"]),
        (json!({"cashDrop": false}), vec![]),
        (json!({"favoritesOnly": true}), vec!["s1"]),
        (json!({"search": "  BLIND "}), vec!["s1"]),
        (json!({"search": "%"}), vec![]),
        (json!({"gameTypes": ["cash"], "tableSizes": [9]}), vec![]),
    ];
    for (query, expected) in cases {
        assert_eq!(ids(&db, query.clone()), expected, "{query}");
    }
}

#[test]
fn sorts_with_unknown_values_last_in_both_directions() {
    let db = library();
    let sorted = |field, descending| {
        let query = SolutionQuery {
            sort: SolutionSort { field, descending },
            ..SolutionQuery::default()
        };
        db.list_solutions(&query)
            .unwrap()
            .into_iter()
            .map(|s| s.id)
            .collect::<Vec<_>>()
    };
    assert_eq!(sorted(SortField::StackBb, false), ["s2", "s1", "s3"]);
    assert_eq!(sorted(SortField::StackBb, true), ["s1", "s2", "s3"]);
    assert_eq!(sorted(SortField::TableSize, true), ["s2", "s1", "s3"]);
    assert_eq!(sorted(SortField::Name, true), ["s3", "s1", "s2"]);
    assert_eq!(sorted(SortField::CreatedAt, false), ["s3", "s1", "s2"]);
}

#[test]
fn rejects_unknown_query_fields() {
    assert!(serde_json::from_value::<SolutionQuery>(json!({"gameType": ["cash"]})).is_err());
}

#[test]
fn sets_and_clears_favorites() {
    let db = library();
    db.set_favorite("s2", true).unwrap();
    db.set_favorite("s2", true).unwrap();
    assert_eq!(ids(&db, json!({"favoritesOnly": true})), ["s2", "s1"]);
    db.set_favorite("s2", false).unwrap();
    db.set_favorite("s1", false).unwrap();
    assert!(ids(&db, json!({"favoritesOnly": true})).is_empty());
    assert!(db.set_favorite("missing", true).is_err());
}

#[test]
fn loads_labelled_samples_once_and_removes_only_them() {
    let db = library();
    let added = db.load_sample_solutions().unwrap();
    assert!(added >= 6);
    assert_eq!(db.load_sample_solutions().unwrap(), 0);

    let samples: Vec<_> = db
        .list_solutions(&SolutionQuery::default())
        .unwrap()
        .into_iter()
        .filter(|s| s.is_sample)
        .collect();
    assert_eq!(samples.len(), added);
    for sample in &samples {
        assert!(sample.name.starts_with("Sample: "), "{}", sample.name);
        // Sample rows never pose as solver, benchmark or imported data.
        assert!(["user_created", "ai_generated"].contains(&sample.origin.as_str()));
        assert_ne!(sample.convergence, "converged");
    }

    assert_eq!(db.remove_sample_solutions().unwrap(), added);
    assert_eq!(ids(&db, json!({})), ["s2", "s1", "s3"]);
}
