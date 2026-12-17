//! Training sessions and the decisions taken in them. A session keeps an immutable snapshot of
//! its configuration (BR-8); decisions are only ever added. An unfinished session can be resumed
//! after a restart: the seed in the snapshot and the decisions of a hand replay it exactly.

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::database::{Database, DatabaseError};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewTrainingSession {
    pub id: String,
    /// Seed, randomness mode and the spot, as the interface needs to rebuild the session.
    pub configuration: Value,
    /// The drill being played; ignored when it no longer exists.
    #[serde(default)]
    pub drill_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TrainingDecision {
    pub id: String,
    pub session_id: String,
    pub hand_number: i64,
    pub branch: i64,
    pub sequence: i64,
    /// The hero's combo, for example "AsKd".
    pub hand: String,
    pub position: String,
    pub street: String,
    pub board: String,
    pub node_path: String,
    pub selected_action: String,
    /// The strategy the answer was judged against, with its provenance.
    pub reference_strategy: Value,
    pub correctness: String,
    pub score: Option<f64>,
    /// Pot, stacks, the frequencies used and the randomness roll.
    #[serde(default)]
    pub metadata: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenSession {
    pub id: String,
    pub started_at: String,
    pub configuration: Value,
    pub total_hands: i64,
    pub decisions: Vec<TrainingDecision>,
}

fn json_text(value: &Value) -> String {
    value.to_string()
}

fn parse(text: String, column: usize) -> rusqlite::Result<Value> {
    serde_json::from_str(&text).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(column, rusqlite::types::Type::Text, Box::new(e))
    })
}

fn decisions_of(
    connection: &Connection,
    session: &str,
) -> Result<Vec<TrainingDecision>, DatabaseError> {
    let rows = connection
        .prepare(
            "SELECT id, session_id, hand_number, branch, sequence, hand, position, street, board,
                    node_path, selected_action, reference_strategy, correctness, score,
                    decision_metadata
             FROM training_decisions WHERE session_id = ?1
             ORDER BY hand_number, branch, sequence, rowid",
        )?
        .query_map([session], |row| {
            Ok(TrainingDecision {
                id: row.get(0)?,
                session_id: row.get(1)?,
                hand_number: row.get(2)?,
                branch: row.get(3)?,
                sequence: row.get(4)?,
                hand: row.get(5)?,
                position: row.get(6)?,
                street: row.get(7)?,
                board: row.get(8)?,
                node_path: row.get(9)?,
                selected_action: row.get(10)?,
                reference_strategy: parse(row.get(11)?, 11)?,
                correctness: row.get(12)?,
                score: row.get(13)?,
                metadata: parse(row.get(14)?, 14)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

impl Database {
    pub fn start_training_session(
        &self,
        session: &NewTrainingSession,
    ) -> Result<(), DatabaseError> {
        self.connection().execute(
            "INSERT INTO training_sessions (id, configuration_snapshot, drill_id)
             VALUES (?1, ?2, (SELECT id FROM drills WHERE id = ?3))",
            params![
                session.id,
                json_text(&session.configuration),
                session.drill_id
            ],
        )?;
        Ok(())
    }

    /// Adds one decision and keeps the hand count of its session. A finished session takes no more.
    pub fn record_training_decision(
        &self,
        decision: &TrainingDecision,
    ) -> Result<(), DatabaseError> {
        let connection = self.connection();
        let open: Option<i64> = connection
            .query_row(
                "SELECT finished_at IS NULL FROM training_sessions WHERE id = ?1",
                [&decision.session_id],
                |r| r.get(0),
            )
            .ok();
        if open != Some(1) {
            return Err(DatabaseError::Sqlite(rusqlite::Error::QueryReturnedNoRows));
        }
        connection.execute(
            "INSERT INTO training_decisions
               (id, session_id, hand_number, branch, sequence, hand, position, street, board,
                node_path, selected_action, reference_strategy, correctness, score,
                decision_metadata)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
            params![
                decision.id,
                decision.session_id,
                decision.hand_number,
                decision.branch,
                decision.sequence,
                decision.hand,
                decision.position,
                decision.street,
                decision.board,
                decision.node_path,
                decision.selected_action,
                json_text(&decision.reference_strategy),
                decision.correctness,
                decision.score,
                json_text(&if decision.metadata.is_null() {
                    Value::Object(Default::default())
                } else {
                    decision.metadata.clone()
                }),
            ],
        )?;
        connection.execute(
            "UPDATE training_sessions SET total_hands = max(total_hands, ?2) WHERE id = ?1",
            params![decision.session_id, decision.hand_number],
        )?;
        Ok(())
    }

    pub fn finish_training_session(&self, id: &str) -> Result<(), DatabaseError> {
        self.connection().execute(
            "UPDATE training_sessions
             SET finished_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE id = ?1 AND finished_at IS NULL",
            [id],
        )?;
        Ok(())
    }

    /// The most recent session that was not finished, with its decisions; `None` when there is none.
    pub fn open_training_session(&self) -> Result<Option<OpenSession>, DatabaseError> {
        let connection = self.connection();
        let found = connection
            .query_row(
                "SELECT id, started_at, configuration_snapshot, total_hands
                 FROM training_sessions WHERE finished_at IS NULL
                 ORDER BY started_at DESC, rowid DESC LIMIT 1",
                [],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        parse(row.get(2)?, 2)?,
                        row.get::<_, i64>(3)?,
                    ))
                },
            )
            .map(Some)
            .or_else(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => Ok(None),
                other => Err(other),
            })?;
        let Some((id, started_at, configuration, total_hands)) = found else {
            return Ok(None);
        };
        let decisions = decisions_of(connection, &id)?;
        Ok(Some(OpenSession {
            id,
            started_at,
            configuration,
            total_hands,
            decisions,
        }))
    }
}
