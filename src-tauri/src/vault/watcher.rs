//! Reports external changes to the open vault.

use std::path::{Path, PathBuf};
use std::time::Duration;

use notify_debouncer_full::notify::{EventKind, RecommendedWatcher, RecursiveMode};
use notify_debouncer_full::{new_debouncer, DebounceEventResult, Debouncer, RecommendedCache};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::paths;
use crate::error::{Error, Result};

pub type Watcher = Debouncer<RecommendedWatcher, RecommendedCache>;

const CHANGED_EVENT: &str = "vault-changed";

#[derive(Clone, Serialize)]
struct Changed {
    vault: String,
    paths: Vec<String>,
}

pub fn watch(app: AppHandle, root: PathBuf) -> Result<Watcher> {
    let to_error = |error: notify_debouncer_full::notify::Error| Error::Other(error.to_string());
    let watched = root.clone();
    let handler = move |result: DebounceEventResult| {
        let Ok(events) = result else { return };
        let mut changed: Vec<String> = events
            .iter()
            .filter(|event| !matches!(event.kind, EventKind::Access(_)))
            .flat_map(|event| event.paths.iter())
            .filter_map(|path| visible(&watched, path))
            .collect();
        changed.sort();
        changed.dedup();
        if !changed.is_empty() {
            let vault = watched.to_string_lossy().into_owned();
            let _ = app.emit(CHANGED_EVENT, Changed { vault, paths: changed });
        }
    };
    let mut debouncer =
        new_debouncer(Duration::from_millis(300), None, handler).map_err(to_error)?;
    debouncer
        .watch(&root, RecursiveMode::Recursive)
        .map_err(to_error)?;
    Ok(debouncer)
}

fn visible(root: &Path, path: &Path) -> Option<String> {
    paths::relative(root, path).filter(|relative| !paths::is_hidden(relative))
}
