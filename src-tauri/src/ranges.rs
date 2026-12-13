//! Stored ranges. Frequencies are validated by the interface, which reads them back through the
//! same validation; the database enforces their bounds.

use std::collections::BTreeMap;

use rusqlite::{params, types::Type, Connection};
use serde::{Deserialize, Serialize};

use crate::database::{Database, DatabaseError};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RangeAction {
    pub id: String,
    pub kind: String,
    /// Left out when absent: the interface rejects a null size.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bb: Option<f64>,
}

/// Hand or combo to action id to frequency.
pub type Hands = BTreeMap<String, BTreeMap<String, f64>>;

fn imported() -> String {
    "imported".into()
}

/// A range to store: imported or built by the user. The classification follows the origin.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewRange {
    pub id: String,
    pub name: String,
    #[serde(default = "imported")]
    pub origin: String,
    pub position: Option<String>,
    pub stack_bb: Option<f64>,
    pub actions: Vec<RangeAction>,
    pub hands: Hands,
    /// Combos the builder must not change.
    #[serde(default)]
    pub locks: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredRange {
    pub id: String,
    pub name: String,
    pub origin: String,
    pub classification: String,
    pub position: Option<String>,
    pub stack_bb: Option<f64>,
    pub actions: Vec<RangeAction>,
    pub hands: Hands,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub locks: Vec<String>,
}

impl Database {
    /// Oldest first.
    pub fn list_ranges(&self) -> Result<Vec<StoredRange>, DatabaseError> {
        let connection = self.connection();
        let mut ranges = connection
            .prepare(
                "SELECT id, name, origin, classification, position, stack_bb, actions_json
                 FROM ranges ORDER BY created_at, rowid",
            )?
            .query_map([], |row| {
                let actions: String = row.get("actions_json")?;
                Ok(StoredRange {
                    id: row.get("id")?,
                    name: row.get("name")?,
                    origin: row.get("origin")?,
                    classification: row.get("classification")?,
                    position: row.get("position")?,
                    stack_bb: row.get("stack_bb")?,
                    actions: serde_json::from_str(&actions).map_err(|e| {
                        rusqlite::Error::FromSqlConversionFailure(6, Type::Text, Box::new(e))
                    })?,
                    hands: Hands::new(),
                    locks: Vec::new(),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut frequencies = connection
            .prepare("SELECT hand, action, frequency FROM range_actions WHERE range_id = ?1")?;
        let mut locks = connection.prepare(
            "SELECT hand FROM range_hands WHERE range_id = ?1 AND locked = 1 ORDER BY hand",
        )?;
        for range in &mut ranges {
            range.locks = locks
                .query_map([&range.id], |row| row.get(0))?
                .collect::<Result<_, _>>()?;
            let mut rows = frequencies.query([&range.id])?;
            while let Some(row) = rows.next()? {
                range
                    .hands
                    .entry(row.get(0)?)
                    .or_default()
                    .insert(row.get(1)?, row.get(2)?);
            }
        }
        Ok(ranges)
    }

    /// All or nothing.
    pub fn save_range(&self, range: &NewRange) -> Result<(), DatabaseError> {
        let classification = match range.origin.as_str() {
            "imported" => "imported_reference",
            "user_created" => "custom_strategy",
            other => {
                return Err(DatabaseError::Sqlite(
                    rusqlite::Error::ToSqlConversionFailure(
                        format!("a range cannot be saved with origin {other}").into(),
                    ),
                ))
            }
        };
        let actions = serde_json::to_string(&range.actions).expect("actions serialize");
        let transaction = self.connection().unchecked_transaction()?;
        transaction.execute(
            "INSERT INTO ranges (id, name, origin, classification, position, stack_bb, actions_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                range.id,
                range.name,
                range.origin,
                classification,
                range.position,
                range.stack_bb,
                actions
            ],
        )?;
        insert_rows(&transaction, range)?;
        transaction.commit()?;
        Ok(())
    }

    /// Replaces a range the user built, all or nothing. Imported ranges keep what was imported.
    pub fn update_range(&self, range: &NewRange) -> Result<(), DatabaseError> {
        let actions = serde_json::to_string(&range.actions).expect("actions serialize");
        let transaction = self.connection().unchecked_transaction()?;
        let updated = transaction.execute(
            "UPDATE ranges SET name = ?2, position = ?3, stack_bb = ?4, actions_json = ?5,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE id = ?1 AND origin = 'user_created'",
            params![
                range.id,
                range.name,
                range.position,
                range.stack_bb,
                actions
            ],
        )?;
        if updated == 0 {
            return Err(DatabaseError::Sqlite(rusqlite::Error::QueryReturnedNoRows));
        }
        // The frequencies go with their hands (ON DELETE CASCADE).
        transaction.execute("DELETE FROM range_hands WHERE range_id = ?1", [&range.id])?;
        insert_rows(&transaction, range)?;
        transaction.commit()?;
        Ok(())
    }

    /// Removing a range that is already gone is not an error.
    pub fn delete_range(&self, id: &str) -> Result<(), DatabaseError> {
        self.connection()
            .execute("DELETE FROM ranges WHERE id = ?1", [id])?;
        Ok(())
    }
}

/// A lock is a flag on the combo's row, which may hold no frequencies.
fn insert_rows(connection: &Connection, range: &NewRange) -> rusqlite::Result<()> {
    let mut hand_row =
        connection.prepare("INSERT INTO range_hands (range_id, hand) VALUES (?1, ?2)")?;
    let mut action_row = connection.prepare(
        "INSERT INTO range_actions (range_id, hand, action, frequency) VALUES (?1, ?2, ?3, ?4)",
    )?;
    for (hand, frequencies) in &range.hands {
        hand_row.execute(params![range.id, hand])?;
        for (action, frequency) in frequencies {
            action_row.execute(params![range.id, hand, action, frequency])?;
        }
    }
    let mut lock_row = connection.prepare(
        "INSERT INTO range_hands (range_id, hand, locked) VALUES (?1, ?2, 1)
         ON CONFLICT (range_id, hand) DO UPDATE SET locked = 1",
    )?;
    for combo in &range.locks {
        lock_row.execute(params![range.id, combo])?;
    }
    Ok(())
}
