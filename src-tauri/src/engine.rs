//! Runs the solver as a separate process: one request on stdin, one JSON message per line on
//! stdout. The app reads nothing else from the engine (docs/ENGINE_INTEGRATION.md). The messages
//! are validated by the interface; this side only moves lines.

use std::{
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    process::{Command, Stdio},
    thread,
};

/// Where the engine is. `GTOADVISOR_ENGINE` overrides it; otherwise the executable is looked up
/// on the PATH. Bundling it as a sidecar is a packaging decision that waits for the owner.
pub fn engine_path() -> PathBuf {
    std::env::var_os("GTOADVISOR_ENGINE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("gtoadvisor-engine"))
}

#[derive(Debug)]
pub enum EngineError {
    /// The program could not be started.
    Spawn(String),
    Io(String),
    /// The engine exited with an error and wrote no message the interface could read.
    Failed {
        status: String,
        stderr: String,
    },
}

impl std::fmt::Display for EngineError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Spawn(e) => write!(f, "cannot start the engine: {e}"),
            Self::Io(e) => write!(f, "cannot talk to the engine: {e}"),
            Self::Failed { status, stderr } => {
                write!(
                    f,
                    "the engine stopped with {status} and no message: {stderr}"
                )
            }
        }
    }
}

impl std::error::Error for EngineError {}

/// Sends `request` to the engine and returns what it wrote, line by line. An engine that exits
/// with an error code after writing messages is not an error here: its `error` message says why.
pub fn run_engine(program: &std::path::Path, request: &str) -> Result<Vec<String>, EngineError> {
    let mut child = Command::new(program)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| EngineError::Spawn(format!("{}: {e}", program.display())))?;

    // Feed stdin from its own thread so a large answer cannot block a large request.
    let mut stdin = child.stdin.take().expect("stdin is piped");
    let body = request.to_owned();
    let writer = thread::spawn(move || stdin.write_all(body.as_bytes()));

    let stderr = child.stderr.take().expect("stderr is piped");
    let errors = thread::spawn(move || {
        BufReader::new(stderr)
            .lines()
            .map_while(Result::ok)
            .collect::<Vec<_>>()
            .join("\n")
    });

    let stdout = child.stdout.take().expect("stdout is piped");
    let lines: Vec<String> = BufReader::new(stdout)
        .lines()
        .collect::<Result<_, _>>()
        .map_err(|e| EngineError::Io(e.to_string()))?;

    let status = child.wait().map_err(|e| EngineError::Io(e.to_string()))?;
    let _ = writer.join();
    let stderr = errors.join().unwrap_or_default();
    if lines.iter().all(|l| l.trim().is_empty()) && !status.success() {
        return Err(EngineError::Failed {
            status: status.to_string(),
            stderr,
        });
    }
    Ok(lines)
}
