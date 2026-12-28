pub mod backup;
pub mod database;
pub mod drills;
pub mod engine;
pub mod ranges;
pub mod solutions;
pub mod solver_runs;
pub mod training;
pub mod value_net;

use std::sync::Mutex;

use database::{Database, DatabaseError, DatabaseStatus};
use drills::{NewDrill, StoredDrill};
use ranges::{NewRange, StoredRange};
use solutions::{SolutionQuery, SolutionSummary};
use solver_runs::{NewSolverRun, SolverRunSummary, StoredSolverRun};
use tauri::{Manager, State};
use training::{NewTrainingSession, OpenSession, TrainingDecision};
use value_net::{ValueNet, ValueNetPrediction, ValueNetSpot, ValueNetStatus};

/// The open database, or why it could not be opened. A failure is shown in the UI
/// instead of preventing the window from appearing.
struct AppDatabase(Result<Mutex<Database>, String>);

impl AppDatabase {
    fn run<T>(
        &self,
        operation: impl FnOnce(&Database) -> Result<T, DatabaseError>,
    ) -> Result<T, String> {
        let db = self.0.as_ref().map_err(Clone::clone)?;
        let db = db.lock().map_err(|_| "database lock poisoned".to_owned())?;
        operation(&db).map_err(|e| e.to_string())
    }

    fn run_mut<T>(
        &self,
        operation: impl FnOnce(&mut Database) -> Result<T, DatabaseError>,
    ) -> Result<T, String> {
        let db = self.0.as_ref().map_err(Clone::clone)?;
        let mut db = db.lock().map_err(|_| "database lock poisoned".to_owned())?;
        operation(&mut db).map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn database_status(db: State<'_, AppDatabase>) -> Result<DatabaseStatus, String> {
    db.run(Database::status)
}

#[tauri::command]
fn list_solutions(
    db: State<'_, AppDatabase>,
    query: SolutionQuery,
) -> Result<Vec<SolutionSummary>, String> {
    db.run(|db| db.list_solutions(&query))
}

#[tauri::command]
fn set_solution_favorite(
    db: State<'_, AppDatabase>,
    id: String,
    favorite: bool,
) -> Result<(), String> {
    db.run(|db| db.set_favorite(&id, favorite))
}

#[tauri::command]
fn load_sample_solutions(db: State<'_, AppDatabase>) -> Result<usize, String> {
    db.run(Database::load_sample_solutions)
}

#[tauri::command]
fn remove_sample_solutions(db: State<'_, AppDatabase>) -> Result<usize, String> {
    db.run(Database::remove_sample_solutions)
}

#[tauri::command]
fn list_ranges(db: State<'_, AppDatabase>) -> Result<Vec<StoredRange>, String> {
    db.run(Database::list_ranges)
}

#[tauri::command]
fn save_range(db: State<'_, AppDatabase>, range: NewRange) -> Result<(), String> {
    db.run(|db| db.save_range(&range))
}

#[tauri::command]
fn update_range(db: State<'_, AppDatabase>, range: NewRange) -> Result<(), String> {
    db.run(|db| db.update_range(&range))
}

#[tauri::command]
fn delete_range(db: State<'_, AppDatabase>, id: String) -> Result<(), String> {
    db.run(|db| db.delete_range(&id))
}

#[tauri::command]
fn start_training_session(
    db: State<'_, AppDatabase>,
    session: NewTrainingSession,
) -> Result<(), String> {
    db.run(|db| db.start_training_session(&session))
}

#[tauri::command]
fn record_training_decision(
    db: State<'_, AppDatabase>,
    decision: TrainingDecision,
) -> Result<(), String> {
    db.run(|db| db.record_training_decision(&decision))
}

#[tauri::command]
fn finish_training_session(db: State<'_, AppDatabase>, id: String) -> Result<(), String> {
    db.run(|db| db.finish_training_session(&id))
}

#[tauri::command]
fn open_training_session(db: State<'_, AppDatabase>) -> Result<Option<OpenSession>, String> {
    db.run(Database::open_training_session)
}

#[tauri::command]
fn save_solver_run(db: State<'_, AppDatabase>, run: NewSolverRun) -> Result<(), String> {
    db.run(|db| db.save_solver_run(&run))
}

#[tauri::command]
fn list_solver_runs(db: State<'_, AppDatabase>) -> Result<Vec<SolverRunSummary>, String> {
    db.run(Database::list_solver_runs)
}

#[tauri::command]
fn load_solver_run(
    db: State<'_, AppDatabase>,
    solution_id: String,
) -> Result<Option<StoredSolverRun>, String> {
    db.run(|db| db.load_solver_run(&solution_id))
}

#[tauri::command]
fn delete_solver_run(db: State<'_, AppDatabase>, solution_id: String) -> Result<(), String> {
    db.run(|db| db.delete_solver_run(&solution_id))
}

#[tauri::command]
fn list_drills(db: State<'_, AppDatabase>) -> Result<Vec<StoredDrill>, String> {
    db.run(Database::list_drills)
}

#[tauri::command]
fn save_drills(db: State<'_, AppDatabase>, drills: Vec<NewDrill>) -> Result<(), String> {
    db.run(|db| db.save_drills(&drills))
}

#[tauri::command]
fn delete_drill(db: State<'_, AppDatabase>, id: String) -> Result<(), String> {
    db.run(|db| db.delete_drill(&id))
}

#[tauri::command]
fn reorder_drills(db: State<'_, AppDatabase>, ids: Vec<String>) -> Result<(), String> {
    db.run(|db| db.reorder_drills(&ids))
}

#[tauri::command]
fn backup_database(db: State<'_, AppDatabase>, path: String) -> Result<(), String> {
    db.run(|db| db.backup_to(std::path::Path::new(&path)))
}

#[tauri::command]
fn restore_database(db: State<'_, AppDatabase>, path: String) -> Result<(), String> {
    db.run_mut(|db| db.restore_from(std::path::Path::new(&path)))
}

/// Where the engine was found, if it was.
#[tauri::command]
fn engine_locate() -> Option<String> {
    engine::locate_engine()
        .filter(|path| path.is_file())
        .map(|path| path.display().to_string())
}

/// Runs the engine on one request and returns its messages, one per line. Blocking work runs off
/// the main thread so the window stays responsive.
#[tauri::command]
async fn engine_run(request: serde_json::Value) -> Result<Vec<String>, String> {
    let body = request.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        engine::run_engine(&engine::engine_path(), &body).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The loaded value net. It is loaded on first use and kept, because opening the model is slow.
#[derive(Default)]
struct AppValueNet(Mutex<Option<ValueNet>>);

fn value_net_path(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    value_net::find_model(app.path().resource_dir().ok().as_deref())
}

/// Where the value net model is and which file it is. Does not load it.
#[tauri::command]
fn value_net_status(app: tauri::AppHandle) -> ValueNetStatus {
    let path = value_net_path(&app);
    ValueNetStatus {
        sha256: path.as_deref().and_then(|p| value_net::sha256_file(p).ok()),
        path: path.map(|p| p.display().to_string()),
        version: "v0.4",
        street: "river",
        warning: "Approximates solver output; it is not a solver and not GTO.",
    }
}

/// Approximate combo values for one river spot. Heavy, so it runs off the main thread.
#[tauri::command]
async fn value_net_predict(
    app: tauri::AppHandle,
    spot: ValueNetSpot,
) -> Result<ValueNetPrediction, String> {
    let path = value_net_path(&app);
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppValueNet>();
        let mut slot = state
            .0
            .lock()
            .map_err(|_| "value net lock poisoned".to_owned())?;
        if slot.is_none() {
            let path = path.ok_or_else(|| value_net::ValueNetError::Missing.to_string())?;
            *slot = Some(ValueNet::load(&path).map_err(|e| e.to_string())?);
        }
        let net = slot.as_mut().ok_or("value net not loaded")?;
        net.predict(&spot).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let path = app.path().app_data_dir()?.join("gtoadvisor.db");
            let database = Database::open(&path)
                .map(Mutex::new)
                .map_err(|e| e.to_string());
            app.manage(AppDatabase(database));
            app.manage(AppValueNet::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            database_status,
            list_solutions,
            set_solution_favorite,
            load_sample_solutions,
            remove_sample_solutions,
            list_ranges,
            save_range,
            update_range,
            delete_range,
            start_training_session,
            record_training_decision,
            finish_training_session,
            open_training_session,
            engine_run,
            engine_locate,
            value_net_status,
            value_net_predict,
            save_solver_run,
            list_solver_runs,
            load_solver_run,
            delete_solver_run,
            list_drills,
            save_drills,
            delete_drill,
            reorder_drills,
            backup_database,
            restore_database
        ])
        .run(tauri::generate_context!())
        .expect("failed to start GTOAdvisor");
}
