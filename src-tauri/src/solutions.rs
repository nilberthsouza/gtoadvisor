//! Solution library: listing with filters and sort, favorites and sample entries.

use rusqlite::{named_params, types::Type, Row};
use serde::{Deserialize, Serialize};

use crate::database::{Database, DatabaseError};

const LIST: &str = include_str!("../queries/list_solutions.sql");
const SAMPLES: &str = include_str!("../samples/solutions.sql");

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SortField {
    #[default]
    Name,
    StackBb,
    TableSize,
    CreatedAt,
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct SolutionSort {
    pub field: SortField,
    pub descending: bool,
}

/// An empty list or `None` does not restrict.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct SolutionQuery {
    pub search: String,
    pub game_types: Vec<String>,
    pub table_sizes: Vec<u8>,
    pub stack_bb: Vec<f64>,
    pub rake_percent: Vec<f64>,
    pub open_size_bb: Vec<f64>,
    pub preflop_sizes: Vec<f64>,
    pub postflop_sizes: Vec<f64>,
    pub statuses: Vec<String>,
    pub origins: Vec<String>,
    pub cold_call: Option<bool>,
    pub cash_drop: Option<bool>,
    pub favorites_only: bool,
    pub sort: SolutionSort,
}

/// `None` means the solution does not specify the attribute.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SolutionSummary {
    pub id: String,
    pub name: String,
    pub origin: String,
    pub classification: String,
    pub status: String,
    pub convergence: String,
    pub game_type: Option<String>,
    pub table_size: Option<u8>,
    pub stack_bb: Option<f64>,
    pub rake_percent: Option<f64>,
    pub rake_cap_bb: Option<f64>,
    pub open_size_bb: Option<f64>,
    pub preflop_sizes: Option<Vec<f64>>,
    pub postflop_sizes: Option<Vec<f64>>,
    pub cold_call: Option<bool>,
    pub cash_drop: Option<bool>,
    pub is_sample: bool,
    pub is_favorite: bool,
    pub created_at: String,
}

impl Database {
    pub fn list_solutions(
        &self,
        query: &SolutionQuery,
    ) -> Result<Vec<SolutionSummary>, DatabaseError> {
        let sql = format!("{LIST}\n{}", order_by(query.sort));
        let mut statement = self.connection().prepare(&sql)?;
        let solutions = statement
            .query_map(
                named_params! {
                    ":search": query.search.trim(),
                    ":game_types": alternatives(&query.game_types),
                    ":table_sizes": alternatives(&query.table_sizes),
                    ":stack_bb": alternatives(&query.stack_bb),
                    ":rake_percent": alternatives(&query.rake_percent),
                    ":open_size_bb": alternatives(&query.open_size_bb),
                    ":preflop_sizes": alternatives(&query.preflop_sizes),
                    ":postflop_sizes": alternatives(&query.postflop_sizes),
                    ":statuses": alternatives(&query.statuses),
                    ":origins": alternatives(&query.origins),
                    ":cold_call": query.cold_call,
                    ":cash_drop": query.cash_drop,
                    ":favorites_only": query.favorites_only,
                },
                summary,
            )?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(solutions)
    }

    /// Fails for an unknown solution when marking it.
    pub fn set_favorite(&self, id: &str, favorite: bool) -> Result<(), DatabaseError> {
        let sql = if favorite {
            "INSERT INTO favorites (solution_id) VALUES (?1) ON CONFLICT (solution_id) DO NOTHING"
        } else {
            "DELETE FROM favorites WHERE solution_id = ?1"
        };
        self.connection().execute(sql, [id])?;
        Ok(())
    }

    /// Returns how many entries were added; loading again adds none.
    pub fn load_sample_solutions(&self) -> Result<usize, DatabaseError> {
        Ok(self.connection().execute(SAMPLES, [])?)
    }

    /// Returns how many entries were removed.
    pub fn remove_sample_solutions(&self) -> Result<usize, DatabaseError> {
        Ok(self
            .connection()
            .execute("DELETE FROM solutions WHERE is_sample = 1", [])?)
    }
}

/// The list as a JSON array for `json_each`, or NULL when empty.
fn alternatives<T: Serialize>(values: &[T]) -> Option<String> {
    (!values.is_empty())
        .then(|| serde_json::to_string(values).expect("strings and numbers serialize"))
}

/// Only fixed column names reach the SQL. Unspecified values sort last in both directions.
fn order_by(sort: SolutionSort) -> String {
    let column = match sort.field {
        SortField::Name => "s.name COLLATE NOCASE",
        SortField::StackBb => "s.stack_bb",
        SortField::TableSize => "s.table_size",
        SortField::CreatedAt => "s.created_at",
    };
    let direction = if sort.descending { "DESC" } else { "ASC" };
    format!("ORDER BY {column} {direction} NULLS LAST, s.name COLLATE NOCASE, s.id")
}

fn summary(row: &Row<'_>) -> rusqlite::Result<SolutionSummary> {
    Ok(SolutionSummary {
        id: row.get("id")?,
        name: row.get("name")?,
        origin: row.get("origin")?,
        classification: row.get("classification")?,
        status: row.get("status")?,
        convergence: row.get("convergence")?,
        game_type: row.get("game_type")?,
        table_size: row.get("table_size")?,
        stack_bb: row.get("stack_bb")?,
        rake_percent: row.get("rake_percent")?,
        rake_cap_bb: row.get("rake_cap_bb")?,
        open_size_bb: row.get("open_size_bb")?,
        preflop_sizes: sizes(row, "preflop_sizes_json")?,
        postflop_sizes: sizes(row, "postflop_sizes_json")?,
        cold_call: row.get("cold_call")?,
        cash_drop: row.get("cash_drop")?,
        is_sample: row.get("is_sample")?,
        is_favorite: row.get("is_favorite")?,
        created_at: row.get("created_at")?,
    })
}

fn sizes(row: &Row<'_>, column: &str) -> rusqlite::Result<Option<Vec<f64>>> {
    let text: Option<String> = row.get(column)?;
    text.map(|text| serde_json::from_str(&text))
        .transpose()
        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, Type::Text, Box::new(e)))
}
