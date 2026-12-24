//! Tauri commands. Each one validates its paths, then delegates to `fs_ops`.

use percent_encoding::percent_decode_str;
use rayon::prelude::*;
use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State};

use super::{fs_ops, paths, watcher, OpenVault, VaultState};
use crate::error::{Error, Result};

#[derive(Serialize)]
pub struct VaultInfo {
    root: String,
    name: String,
}

#[tauri::command(async)]
pub fn open_vault(app: AppHandle, state: State<VaultState>, path: String) -> Result<VaultInfo> {
    let root = dunce::canonicalize(&path)?;
    if !root.is_dir() {
        return Err(Error::Other(format!("Not a folder: {path}")));
    }
    let watcher = watcher::watch(app.clone(), root.clone())?;
    // Lets the webview display images and PDFs stored in the vault.
    app.asset_protocol_scope()
        .allow_directory(&root, true)
        .map_err(|e| Error::Other(e.to_string()))?;
    let info = VaultInfo {
        name: root
            .file_name()
            .map_or_else(|| path.clone(), |n| n.to_string_lossy().into_owned()),
        root: root.to_string_lossy().into_owned(),
    };
    let mut open = state.0.lock().map_err(|e| Error::Other(e.to_string()))?;
    *open = Some(OpenVault { root, _watcher: watcher });
    Ok(info)
}

#[tauri::command(async)]
pub fn create_vault(parent: String, name: String) -> Result<String> {
    let parent = dunce::canonicalize(parent)?;
    let path = paths::resolve(&parent, &name)?;
    fs_ops::create_dir(&path)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command(async)]
pub fn list_files(state: State<VaultState>, vault: String) -> Result<Vec<fs_ops::Entry>> {
    Ok(fs_ops::list(&state.root(&vault)?))
}

#[tauri::command(async)]
pub fn read_file(state: State<VaultState>, vault: String, path: String) -> Result<String> {
    fs_ops::read_text(&paths::resolve(&state.root(&vault)?, &path)?)
}

/// Raw bytes, for extracting text from documents.
#[tauri::command(async)]
pub fn read_binary(state: State<VaultState>, vault: String, path: String) -> Result<Response> {
    let target = paths::resolve(&state.root(&vault)?, &path)?;
    Ok(Response::new(std::fs::read(target)?))
}

/// Batch read used for indexing. Unreadable files are reported as `None`.
#[tauri::command(async)]
pub fn read_files(
    state: State<VaultState>,
    vault: String,
    paths: Vec<String>,
) -> Result<Vec<Option<String>>> {
    let root = state.root(&vault)?;
    Ok(paths
        .par_iter()
        .map(|path| {
            let path = super::paths::resolve(&root, path).ok()?;
            fs_ops::read_text(&path).ok()
        })
        .collect())
}

#[tauri::command(async)]
pub fn write_file(
    state: State<VaultState>,
    vault: String,
    path: String,
    content: String,
    expected: Option<String>,
) -> Result<()> {
    let target = paths::resolve_writable(&state.root(&vault)?, &path)?;
    fs_ops::write_text(&target, &content, expected.as_deref())
}

#[tauri::command(async)]
pub fn create_file(
    state: State<VaultState>,
    vault: String,
    path: String,
    content: String,
) -> Result<()> {
    let target = paths::resolve_writable(&state.root(&vault)?, &path)?;
    fs_ops::write_new(&target, content.as_bytes())
}

/// Saves an attachment. The bytes are the raw request body; vault and path are
/// percent-encoded headers.
#[tauri::command(async)]
pub fn create_binary(state: State<VaultState>, request: Request<'_>) -> Result<()> {
    let header = |name: &str| {
        let value = request.headers().get(name).and_then(|v| v.to_str().ok());
        value
            .map(|v| percent_decode_str(v).decode_utf8_lossy().into_owned())
            .ok_or_else(|| Error::Other(format!("Missing header: {name}")))
    };
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(Error::Other("Expected raw bytes".into()));
    };
    let root = state.root(&header("vault")?)?;
    fs_ops::write_new(&paths::resolve_writable(&root, &header("path")?)?, bytes)
}

#[tauri::command(async)]
pub fn create_folder(state: State<VaultState>, vault: String, path: String) -> Result<()> {
    fs_ops::create_dir(&paths::resolve_writable(&state.root(&vault)?, &path)?)
}

#[tauri::command(async)]
pub fn rename_path(
    state: State<VaultState>,
    vault: String,
    from: String,
    to: String,
) -> Result<()> {
    let root = state.root(&vault)?;
    fs_ops::rename(
        &paths::resolve_writable(&root, &from)?,
        &paths::resolve_writable(&root, &to)?,
    )
}

#[tauri::command(async)]
pub fn copy_file(state: State<VaultState>, vault: String, from: String, to: String) -> Result<()> {
    let root = state.root(&vault)?;
    fs_ops::copy_new(
        &paths::resolve(&root, &from)?,
        &paths::resolve_writable(&root, &to)?,
    )
}

#[tauri::command(async)]
pub fn trash_path(state: State<VaultState>, vault: String, path: String) -> Result<()> {
    fs_ops::trash(&paths::resolve_writable(&state.root(&vault)?, &path)?)
}

#[tauri::command(async)]
pub fn open_in_default_app(state: State<VaultState>, vault: String, path: String) -> Result<()> {
    let target = paths::resolve(&state.root(&vault)?, &path)?;
    // Opening runs programs and scripts, so refuse anything executable.
    const BLOCKED: [&str; 12] = [
        "exe", "bat", "cmd", "com", "msi", "ps1", "vbs", "js", "jse", "wsf", "scr", "lnk",
    ];
    let extension = target.extension().map(|e| e.to_string_lossy().to_lowercase());
    if extension.is_some_and(|e| BLOCKED.contains(&e.as_str())) {
        return Err(Error::Other("Aerium does not launch executable files".into()));
    }
    tauri_plugin_opener::open_path(target, None::<&str>).map_err(|e| Error::Other(e.to_string()))
}

/// Shows a vault item (or the vault itself when `path` is empty) in the file manager.
#[tauri::command(async)]
pub fn reveal_path(state: State<VaultState>, vault: String, path: String) -> Result<()> {
    let root = state.root(&vault)?;
    let target = if path.is_empty() { root } else { paths::resolve(&root, &path)? };
    tauri_plugin_opener::reveal_item_in_dir(target).map_err(|e| Error::Other(e.to_string()))
}
