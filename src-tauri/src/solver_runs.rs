//! Finished solver runs. A run is stored as a solution (origin `local_simulation`, classification
//! `solver_output`), the job that made it with its request, and its result with the strategies
//! (BR-2, BR-3). A partial run stays labelled partial and can never be converged. Only the
//! engine's own algorithms are accepted: nothing heuristic is stored as solver output.

use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::database::{Database, DatabaseError};

const ALGORITHMS: [&str; 3] = ["cfr", "cfr_plus", "dcfr"];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewSolverRun {
    pub job_id: String,
    pub solution_id: String,
    pub name: String,
    /// `completed` or `partial`, as the engine reported it.
    pub status: String,
    /// `converged`, `not_converged` or `unknown`, as the engine reported it.
    pub convergence: String,
    pub stack_bb: Option<f64>,
    pub rake_percent: Option<f64>,
    /// The request that made the run: everything needed to run it again.
    pub request: Value,
    /// The result's metadata: algorithm, version, iterations, seed, time and convergence.
    pub metadata: Value,
    pub strategies: Value,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverRunSummary {
    pub job_id: String,
    pub solution_id: String,
    pub name: String,
    pub status: String,
    pub convergence: String,
    pub created_at: String,
    pub request: Value,
    pub metadata: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredSolverRun {
    #[serde(flatten)]
    pub summary: SolverRunSummary,
    pub strategies: Value,
    pub warnings: Vec<String>,
}

fn refuse(message: &str) -> DatabaseError {
    DatabaseError::Sqlite(rusqlite::Error::InvalidParameterName(message.to_owned()))
}

fn parse(text: String, column: usize) -> rusqlite::Result<Value> {
    serde_json::from_str(&text).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(column, rusqlite::types::Type::Text, Box::new(e))
    })
}

const SELECT: &str = "SELECT s.id, j.id, s.name, s.status, s.convergence, s.created_at,
                             j.request_json, s.metadata_json, r.strategies_json
                      FROM solutions s
                      JOIN simulation_jobs j ON j.solution_id = s.id
                      JOIN simulation_results r ON r.job_id = j.id";

fn read(row: &rusqlite::Row<'_>) -> rusqlite::Result<(SolverRunSummary, Value)> {
    let metadata = parse(row.get(7)?, 7)?;
    let strategies = match row.get::<_, Option<String>>(8)? {
        Some(text) => parse(text, 8)?,
        None => Value::Array(vec![]),
    };
    Ok((
        SolverRunSummary {
            solution_id: row.get(0)?,
            job_id: row.get(1)?,
            name: row.get(2)?,
            status: row.get(3)?,
            convergence: row.get(4)?,
            created_at: row.get(5)?,
            request: parse(row.get(6)?, 6)?,
            metadata,
        },
        strategies,
    ))
}

impl Database {
    /// Stores a run; storing the same solution again replaces it (the same request gives the same
    /// ids). Nothing is stored when any part is refused.
    pub fn save_solver_run(&self, run: &NewSolverRun) -> Result<(), DatabaseError> {
        if !matches!(run.status.as_str(), "completed" | "partial") {
            return Err(refuse("a stored run is completed or partial"));
        }
        if !matches!(
            run.convergence.as_str(),
            "converged" | "not_converged" | "unknown"
        ) {
            return Err(refuse("unknown convergence status"));
        }
        if run.status == "partial" && run.convergence == "converged" {
            return Err(refuse("a partial run is never converged"));
        }
        let algorithm = run
            .metadata
            .get("algorithm")
            .and_then(Value::as_str)
            .unwrap_or("");
        if !ALGORITHMS.contains(&algorithm) {
            return Err(refuse(
                "only the engine's own algorithms are stored as solver output",
            ));
        }
        let mut metadata = run.metadata.clone();
        let object = metadata
            .as_object_mut()
            .ok_or_else(|| refuse("the run's metadata is an object"))?;
        let convergence = object.get("convergence").cloned().unwrap_or(Value::Null);
        if !convergence.is_object() {
            return Err(refuse("the run's metadata lacks its convergence"));
        }
        // Diagnostics the library trigger requires before it lets a run be called converged.
        object.insert("convergence_metrics".into(), convergence);
        object.insert("job_id".into(), Value::String(run.job_id.clone()));
        object.insert(
            "warnings".into(),
            serde_json::to_value(&run.warnings).unwrap(),
        );

        let connection = self.connection();
        let transaction = connection.unchecked_transaction()?;
        transaction.execute(
            "DELETE FROM simulation_jobs WHERE solution_id = ?1",
            [&run.solution_id],
        )?;
        transaction.execute("DELETE FROM solutions WHERE id = ?1", [&run.solution_id])?;
        transaction.execute(
            "INSERT INTO solutions
               (id, name, origin, classification, status, convergence, metadata_json,
                game_type, table_size, stack_bb, rake_percent)
             VALUES (?1, ?2, 'local_simulation', 'solver_output', ?3, ?4, ?5, 'cash', 2, ?6, ?7)",
            params![
                run.solution_id,
                run.name,
                run.status,
                run.convergence,
                metadata.to_string(),
                run.stack_bb,
                run.rake_percent,
            ],
        )?;
        // A run that stopped before its iterations was cut short, so its job is cancelled.
        let job_status = if run.status == "completed" {
            "completed"
        } else {
            "cancelled"
        };
        transaction.execute(
            "INSERT INTO simulation_jobs (id, solution_id, status, request_json)
             VALUES (?1, ?2, ?3, ?4)",
            params![
                run.job_id,
                run.solution_id,
                job_status,
                run.request.to_string()
            ],
        )?;
        transaction.execute(
            "INSERT INTO simulation_results (id, job_id, complete, metadata_json, data_path, strategies_json)
             VALUES (?1, ?2, ?3, ?4, 'embedded', ?5)",
            params![
                format!("{}:result", run.job_id),
                run.job_id,
                (run.status == "completed") as i64,
                metadata.to_string(),
                run.strategies.to_string(),
            ],
        )?;
        transaction.commit()?;
        Ok(())
    }

    /// Newest first, without the strategies.
    pub fn list_solver_runs(&self) -> Result<Vec<SolverRunSummary>, DatabaseError> {
        let sql = format!("{SELECT} ORDER BY s.created_at DESC, s.rowid DESC");
        let rows = self
            .connection()
            .prepare(&sql)?
            .query_map([], read)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows.into_iter().map(|(summary, _)| summary).collect())
    }

    pub fn load_solver_run(
        &self,
        solution_id: &str,
    ) -> Result<Option<StoredSolverRun>, DatabaseError> {
        let sql = format!("{SELECT} WHERE s.id = ?1");
        let found = self
            .connection()
            .query_row(&sql, [solution_id], read)
            .optional()?;
        Ok(found.map(|(summary, strategies)| {
            let warnings = summary
                .metadata
                .get("warnings")
                .and_then(Value::as_array)
                .map(|list| {
                    list.iter()
                        .filter_map(|w| w.as_str().map(str::to_owned))
                        .collect()
                })
                .unwrap_or_default();
            StoredSolverRun {
                summary,
                strategies,
                warnings,
            }
        }))
    }

    pub fn delete_solver_run(&self, solution_id: &str) -> Result<(), DatabaseError> {
        let transaction = self.connection().unchecked_transaction()?;
        transaction.execute(
            "DELETE FROM simulation_jobs WHERE solution_id = ?1",
            [solution_id],
        )?;
        transaction.execute("DELETE FROM solutions WHERE id = ?1", [solution_id])?;
        transaction.commit()?;
        Ok(())
    }
}
