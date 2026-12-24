pub mod commands;
pub mod fs_ops;
pub mod paths;
pub mod watcher;

use std::path::PathBuf;
use std::sync::Mutex;

use crate::error::{Error, Result};

/// The vault currently open in the window.
#[derive(Default)]
pub struct VaultState(pub Mutex<Option<OpenVault>>);

pub struct OpenVault {
    pub root: PathBuf,
    /// Kept alive for as long as the vault is open.
    pub _watcher: watcher::Watcher,
}

impl VaultState {
    /// Root of the open vault, provided it is the one the caller means. This stops
    /// a late save from a previous vault landing in the current one.
    pub fn root(&self, vault: &str) -> Result<PathBuf> {
        let guard = self.0.lock().map_err(|e| Error::Other(e.to_string()))?;
        match guard.as_ref() {
            Some(open) if open.root.to_string_lossy() == vault => Ok(open.root.clone()),
            _ => Err(Error::Other("That vault is not open".into())),
        }
    }
}
