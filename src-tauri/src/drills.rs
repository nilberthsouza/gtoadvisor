//! Saved drills and their tags. A configuration is versioned JSON that the interface validates.
//! Deleting a drill keeps the sessions played with it: each has its own snapshot (BR-8).

use rusqlite::{params, Connection, TransactionBehavior};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::database::{Database, DatabaseError};

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Tag {
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NewDrill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub format: String,
    pub configuration: Value,
    pub tags: Vec<Tag>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredDrill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub configuration: Value,
    pub tags: Vec<Tag>,
    pub hands_played: i64,
    pub average_score: Option<f64>,
}

fn tags_of(connection: &Connection, drill: &str) -> Result<Vec<Tag>, DatabaseError> {
    let tags = connection
        .prepare(
            "SELECT t.name, t.color FROM drill_tags d JOIN tags t ON t.id = d.tag_id
             WHERE d.drill_id = ?1 ORDER BY t.name",
        )?
        .query_map([drill], |row| {
            Ok(Tag {
                name: row.get(0)?,
                color: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(tags)
}

fn drop_unused_tags(connection: &Connection) -> rusqlite::Result<usize> {
    connection.execute(
        "DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM drill_tags)",
        [],
    )
}

impl Database {
    /// In the user's order.
    pub fn list_drills(&self) -> Result<Vec<StoredDrill>, DatabaseError> {
        let connection = self.connection();
        let mut drills = connection
            .prepare(
                "SELECT d.id, d.name, d.description, d.configuration_json,
                   (SELECT coalesce(sum(s.total_hands), 0) FROM training_sessions s
                     WHERE s.drill_id = d.id),
                   (SELECT avg(t.score) FROM training_decisions t
                     JOIN training_sessions s ON s.id = t.session_id WHERE s.drill_id = d.id)
                 FROM drills d ORDER BY d.position, d.created_at, d.rowid",
            )?
            .query_map([], |row| {
                let configuration: String = row.get(3)?;
                Ok(StoredDrill {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    description: row.get(2)?,
                    configuration: serde_json::from_str(&configuration).map_err(|e| {
                        rusqlite::Error::FromSqlConversionFailure(
                            3,
                            rusqlite::types::Type::Text,
                            Box::new(e),
                        )
                    })?,
                    tags: Vec::new(),
                    hands_played: row.get(4)?,
                    average_score: row.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for drill in &mut drills {
            drill.tags = tags_of(connection, &drill.id)?;
        }
        Ok(drills)
    }

    /// Creates or updates the drills, all or none. New ones go last; a tag's color is shared by
    /// every drill that has it.
    pub fn save_drills(&self, drills: &[NewDrill]) -> Result<(), DatabaseError> {
        let transaction = rusqlite::Transaction::new_unchecked(
            self.connection(),
            TransactionBehavior::Immediate,
        )?;
        for drill in drills {
            transaction.execute(
                "INSERT INTO drills (id, name, description, format, configuration_json, position)
                 VALUES (?1, ?2, ?3, ?4, ?5, (SELECT coalesce(max(position), -1) + 1 FROM drills))
                 ON CONFLICT (id) DO UPDATE SET
                   name = excluded.name, description = excluded.description,
                   format = excluded.format, configuration_json = excluded.configuration_json,
                   updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')",
                params![
                    drill.id,
                    drill.name,
                    drill.description,
                    drill.format,
                    drill.configuration.to_string()
                ],
            )?;
            transaction.execute("DELETE FROM drill_tags WHERE drill_id = ?1", [&drill.id])?;
            for tag in &drill.tags {
                transaction.execute(
                    "INSERT INTO tags (id, name, color) VALUES (lower(hex(randomblob(16))), ?1, ?2)
                     ON CONFLICT (name) DO UPDATE SET color = excluded.color",
                    params![tag.name, tag.color],
                )?;
                transaction.execute(
                    "INSERT OR IGNORE INTO drill_tags (drill_id, tag_id)
                     SELECT ?1, id FROM tags WHERE name = ?2",
                    params![drill.id, tag.name],
                )?;
            }
        }
        drop_unused_tags(&transaction)?;
        transaction.commit()?;
        Ok(())
    }

    pub fn delete_drill(&self, id: &str) -> Result<(), DatabaseError> {
        let connection = self.connection();
        connection.execute("DELETE FROM drills WHERE id = ?1", [id])?;
        drop_unused_tags(connection)?;
        Ok(())
    }

    pub fn reorder_drills(&self, ids: &[String]) -> Result<(), DatabaseError> {
        let transaction = rusqlite::Transaction::new_unchecked(
            self.connection(),
            TransactionBehavior::Immediate,
        )?;
        for (position, id) in (0_i64..).zip(ids) {
            transaction.execute(
                "UPDATE drills SET position = ?2 WHERE id = ?1",
                params![id, position],
            )?;
        }
        transaction.commit()?;
        Ok(())
    }
}
