use gtoadvisor_lib::database::Database;
use gtoadvisor_lib::solutions::SolutionQuery;
use gtoadvisor_lib::solver_runs::NewSolverRun;
use serde_json::json;

fn run(solution: &str, status: &str, convergence: &str) -> NewSolverRun {
    NewSolverRun {
        job_id: format!("job-{solution}"),
        solution_id: solution.into(),
        name: format!("As 7d 2c ({solution})"),
        status: status.into(),
        convergence: convergence.into(),
        stack_bb: Some(97.5),
        rake_percent: Some(0.0),
        request: json!({"operation": "solve", "configuration": {"iterations": 500, "seed": 1}}),
        metadata: json!({
            "algorithm": "dcfr",
            "algorithm_version": "1.2",
            "iterations": 500,
            "seed": 1,
            "computation_time_ms": 42,
            "convergence": {"status": convergence, "exploitability_percent_pot": 0.4}
        }),
        strategies: json!([{"player": "OOP", "path": [], "actions": ["check"], "frequencies": {"AA": [1.0]}}]),
        warnings: vec!["abstraction declared".into()],
    }
}

fn count(db: &Database, table: &str) -> i64 {
    db.connection()
        .query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
        .unwrap()
}

#[test]
fn stores_the_job_configuration_algorithm_seed_and_iterations_with_the_result() {
    let db = Database::open_in_memory().unwrap();
    db.save_solver_run(&run("a", "completed", "converged"))
        .unwrap();
    let listed = db.list_solver_runs().unwrap();
    assert_eq!(listed.len(), 1);
    let one = &listed[0];
    assert_eq!(one.job_id, "job-a");
    assert_eq!(one.request["configuration"]["iterations"], 500);
    assert_eq!(one.metadata["algorithm"], "dcfr");
    assert_eq!(one.metadata["algorithm_version"], "1.2");
    assert_eq!(one.metadata["seed"], 1);
    assert_eq!(one.metadata["iterations"], 500);
    assert_eq!(one.convergence, "converged");
}

#[test]
fn loads_the_strategies_and_warnings_back() {
    let db = Database::open_in_memory().unwrap();
    db.save_solver_run(&run("a", "completed", "unknown"))
        .unwrap();
    let stored = db.load_solver_run("a").unwrap().unwrap();
    assert_eq!(stored.strategies[0]["frequencies"]["AA"][0], 1.0);
    assert_eq!(stored.warnings, ["abstraction declared"]);
    assert!(db.load_solver_run("missing").unwrap().is_none());
}

#[test]
fn keeps_a_partial_run_labelled_partial_and_never_converged() {
    let db = Database::open_in_memory().unwrap();
    db.save_solver_run(&run("p", "partial", "not_converged"))
        .unwrap();
    assert_eq!(db.list_solver_runs().unwrap()[0].status, "partial");
    assert!(db
        .save_solver_run(&run("q", "partial", "converged"))
        .is_err());
    assert_eq!(count(&db, "solutions"), 1);
}

#[test]
fn refuses_what_is_not_solver_output() {
    let db = Database::open_in_memory().unwrap();
    let mut mock = run("m", "completed", "converged");
    mock.metadata["algorithm"] = json!("mock");
    assert!(db.save_solver_run(&mock).is_err());
    let mut running = run("r", "running", "unknown");
    running.status = "running".into();
    assert!(db.save_solver_run(&running).is_err());
    for table in ["solutions", "simulation_jobs", "simulation_results"] {
        assert_eq!(count(&db, table), 0, "{table}");
    }
}

#[test]
fn saves_nothing_when_a_part_is_refused() {
    let db = Database::open_in_memory().unwrap();
    let mut bad = run("b", "completed", "converged");
    bad.strategies = json!({"not": "a list"});
    assert!(db.save_solver_run(&bad).is_err());
    for table in ["solutions", "simulation_jobs", "simulation_results"] {
        assert_eq!(count(&db, table), 0, "{table}");
    }
}

#[test]
fn replaces_a_run_stored_again_and_deletes_it_completely() {
    let db = Database::open_in_memory().unwrap();
    db.save_solver_run(&run("a", "completed", "unknown"))
        .unwrap();
    db.save_solver_run(&run("a", "completed", "converged"))
        .unwrap();
    assert_eq!(count(&db, "simulation_results"), 1);
    assert_eq!(db.list_solver_runs().unwrap()[0].convergence, "converged");
    db.delete_solver_run("a").unwrap();
    for table in ["solutions", "simulation_jobs", "simulation_results"] {
        assert_eq!(count(&db, table), 0, "{table}");
    }
}

#[test]
fn appears_in_the_solution_library_as_solver_output() {
    let db = Database::open_in_memory().unwrap();
    db.save_solver_run(&run("a", "completed", "converged"))
        .unwrap();
    let listed = db.list_solutions(&SolutionQuery::default()).unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].classification, "solver_output");
    assert_eq!(listed[0].origin, "local_simulation");
}
