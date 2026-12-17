//! Backup and restore of the whole database. A backup never overwrites a file; a restore checks
//! the backup first and keeps a copy of what it replaces.

use std::{fs, path::Path};

use rusqlite::{Connection, OpenFlags};

use crate::database::{Database, DatabaseError, SCHEMA_VERSION};

fn invalid(reason: &str) -> DatabaseError {
    DatabaseError::Io(std::io::Error::new(
        std::io::ErrorKind::InvalidData,
        reason.to_owned(),
    ))
}

/// Refuses anything that is not an intact GTOAdvisor database this version can read.
fn validate(path: &Path) -> Result<(), DatabaseError> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let check: String = connection.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if check != "ok" {
        return Err(invalid("the backup file is damaged"));
    }
    let version: u32 = connection.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    let tables: u32 = connection.query_row(
        "SELECT count(*) FROM sqlite_master
         WHERE type = 'table' AND name IN ('solutions', 'ranges', 'drills', 'training_sessions')",
        [],
        |r| r.get(0),
    )?;
    if version == 0 || tables != 4 {
        return Err(invalid("the file is not a GTOAdvisor database"));
    }
    if version > SCHEMA_VERSION {
        return Err(DatabaseError::NewerSchema {
            found: version,
            supported: SCHEMA_VERSION,
        });
    }
    Ok(())
}

impl Database {
    /// Writes a consistent copy to `target`, which must not exist yet.
    pub fn backup_to(&self, target: &Path) -> Result<(), DatabaseError> {
        if target.exists() {
            return Err(invalid("that file already exists; choose another name"));
        }
        let target = target
            .to_str()
            .ok_or_else(|| invalid("the path is not valid text"))?;
        self.connection().execute("VACUUM INTO ?1", [target])?;
        Ok(())
    }

    /// Replaces the database with the backup at `source` and reopens it, applying any missing
    /// migrations. The replaced database is left next to it, ending in `.before-restore`.
    pub fn restore_from(&mut self, source: &Path) -> Result<(), DatabaseError> {
        validate(source)?;
        let live = self
            .connection()
            .path()
            .filter(|p| !p.is_empty())
            .map(std::path::PathBuf::from)
            .ok_or_else(|| invalid("this database has no file"))?;
        if fs::canonicalize(source)? == fs::canonicalize(&live)? {
            return Err(invalid("that is the database already in use"));
        }
        let staged = live.with_extension("db.restoring");
        fs::copy(source, &staged)?;
        let previous = live.with_extension("db.before-restore");
        if previous.exists() {
            fs::remove_file(&previous)?;
        }
        self.backup_to(&previous)?;

        // Windows does not replace a file that is open, so the connection is closed first.
        let placeholder = Database::open_in_memory()?;
        drop(std::mem::replace(self, placeholder));
        let swapped = fs::rename(&staged, &live);
        match Database::open(&live) {
            Ok(restored) => *self = restored,
            Err(error) => {
                // Never leave the application writing to the in-memory placeholder.
                fs::copy(&previous, &live)?;
                *self = Database::open(&live)?;
                return Err(error);
            }
        }
        swapped?;
        Ok(())
    }
}
