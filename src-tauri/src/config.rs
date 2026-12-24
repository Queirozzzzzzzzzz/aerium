//! Aerium's own data (settings, workspace state, caches), stored in the app data
//! directory and never inside a vault.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::error::{Error, Result};
use crate::vault::fs_ops;

fn config_file(app: &AppHandle, name: &str) -> Result<PathBuf> {
    let valid = !name.is_empty()
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !valid {
        return Err(Error::InvalidPath(name.to_string()));
    }
    let dir = app.path().app_data_dir().map_err(|e| Error::Other(e.to_string()))?;
    Ok(dir.join(format!("{name}.json")))
}

#[tauri::command(async)]
pub fn read_config(app: AppHandle, name: String) -> Result<Option<String>> {
    let file = config_file(&app, &name)?;
    if !file.exists() {
        return Ok(None);
    }
    fs_ops::read_text(&file).map(Some)
}

#[tauri::command(async)]
pub fn write_config(app: AppHandle, name: String, content: String) -> Result<()> {
    fs_ops::write_atomic(&config_file(&app, &name)?, content.as_bytes())
}
