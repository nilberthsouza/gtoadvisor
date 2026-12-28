//! Runs the solver as a separate process: one request on stdin, one JSON message per line on
//! stdout. The app reads nothing else from the engine (docs/ENGINE_INTEGRATION.md). The messages
//! are validated by the interface; this side only moves lines.

use std::{
    ffi::OsStr,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
};

/// How far above the app's folder a checkout of the engine is looked for. From
/// `gtoadvisor/src-tauri/target/<profile>` this reaches the folder holding both repositories.
const PARENTS: usize = 4;

/// Looks for the engine: beside the app, on the PATH, then as a release build of a
/// `gtoadvisor-engine` checkout next to the app's sources.
pub fn find_engine(app_dir: Option<&Path>, search_path: Option<&OsStr>) -> Option<PathBuf> {
    let name = format!("gtoadvisor-engine{}", std::env::consts::EXE_SUFFIX);
    let beside = app_dir.map(|dir| dir.join(&name));
    let on_path = search_path
        .into_iter()
        .flat_map(std::env::split_paths)
        // An empty or relative entry would depend on the folder the app was started from.
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(&name));
    let checkouts = app_dir
        .into_iter()
        .flat_map(|dir| dir.ancestors().take(PARENTS + 1))
        .map(|dir| {
            dir.join("gtoadvisor-engine")
                .join("target")
                .join("release")
                .join(&name)
        });
    beside
        .into_iter()
        .chain(on_path)
        .chain(checkouts)
        .find(|candidate| candidate.is_file())
}

/// The engine of this computer. `GTOADVISOR_ENGINE` overrides the search.
pub fn locate_engine() -> Option<PathBuf> {
    if let Some(chosen) = std::env::var_os("GTOADVISOR_ENGINE") {
        return Some(PathBuf::from(chosen));
    }
    let app = std::env::current_exe().ok();
    find_engine(
        app.as_deref().and_then(Path::parent),
        std::env::var_os("PATH").as_deref(),
    )
}

/// What to start. With nothing found, the bare name makes the error say what is missing.
pub fn engine_path() -> PathBuf {
    locate_engine().unwrap_or_else(|| PathBuf::from("gtoadvisor-engine"))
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

/// The app has no console, so Windows would open one for the engine (a console program). The
/// pipes carry everything, so the window is only noise: ask Windows not to create it.
#[cfg(windows)]
fn hide_console(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console(_command: &mut Command) {}

/// Sends `request` to the engine and returns what it wrote, line by line. An engine that exits
/// with an error code after writing messages is not an error here: its `error` message says why.
pub fn run_engine(program: &Path, request: &str) -> Result<Vec<String>, EngineError> {
    let mut command = Command::new(program);
    command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    hide_console(&mut command);
    let mut child = command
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
