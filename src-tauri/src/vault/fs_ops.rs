//! Filesystem operations on paths that were already validated by `paths`.

use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, UNIX_EPOCH};

use serde::Serialize;
use walkdir::WalkDir;

use super::paths;
use crate::error::{Error, Result};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub path: String,
    pub is_dir: bool,
    pub mtime: u64,
    pub size: u64,
}

fn mtime_ms(metadata: &fs::Metadata) -> u64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |elapsed| elapsed.as_millis() as u64)
}

/// All visible files and folders in the vault. Symlinks are not followed.
pub fn list(root: &Path) -> Vec<Entry> {
    WalkDir::new(root)
        .min_depth(1)
        .into_iter()
        .filter_entry(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
        .filter_map(|entry| {
            let entry = entry.ok()?;
            if entry.file_type().is_symlink() {
                return None;
            }
            let metadata = entry.metadata().ok()?;
            Some(Entry {
                path: paths::relative(root, entry.path())?,
                is_dir: metadata.is_dir(),
                mtime: mtime_ms(&metadata),
                size: metadata.len(),
            })
        })
        .collect()
}

pub fn read_text(path: &Path) -> Result<String> {
    String::from_utf8(fs::read(path)?)
        .map_err(|_| Error::Other("This file is not valid UTF-8 text".into()))
}

fn ensure_parent(path: &Path) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    Ok(())
}

/// Writes to a temporary sibling and renames it over the target, so a crash can
/// never leave a half-written note behind.
pub fn write_atomic(path: &Path, content: &[u8]) -> Result<()> {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    ensure_parent(path)?;
    let temp = path.with_file_name(format!(
        ".aerium-{}-{}.tmp",
        std::process::id(),
        COUNTER.fetch_add(1, Ordering::Relaxed)
    ));
    let result = write_new(&temp, content).and_then(|()| replace(&temp, path));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

/// Antivirus and sync tools can lock a file briefly on Windows, so retry.
fn replace(from: &Path, to: &Path) -> Result<()> {
    let mut attempt = 0;
    loop {
        match fs::rename(from, to) {
            Ok(()) => return Ok(()),
            Err(_) if attempt < 5 => {
                attempt += 1;
                std::thread::sleep(Duration::from_millis(20 * attempt));
            }
            Err(error) => return Err(error.into()),
        }
    }
}

/// Replaces a text file only if it still holds `expected` (when given).
pub fn write_text(path: &Path, content: &str, expected: Option<&str>) -> Result<()> {
    if let Some(expected) = expected {
        let current = fs::read(path).ok();
        let unchanged = current
            .as_deref()
            .is_some_and(|bytes| bytes == expected.as_bytes() || bytes == content.as_bytes());
        if !unchanged {
            return Err(Error::Conflict(path.display().to_string()));
        }
    }
    write_atomic(path, content.as_bytes())
}

/// Creates a file, failing if anything is already there.
pub fn write_new(path: &Path, content: &[u8]) -> Result<()> {
    ensure_parent(path)?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|error| match error.kind() {
            std::io::ErrorKind::AlreadyExists => Error::Exists(path.display().to_string()),
            _ => error.into(),
        })?;
    file.write_all(content)?;
    file.sync_all()?;
    Ok(())
}

pub fn create_dir(path: &Path) -> Result<()> {
    if path.exists() {
        return Err(Error::Exists(path.display().to_string()));
    }
    Ok(fs::create_dir_all(path)?)
}

/// Renames or moves a file or folder without ever overwriting another one.
pub fn rename(from: &Path, to: &Path) -> Result<()> {
    // Windows is case-insensitive: "note.md" -> "Note.md" targets the same file.
    let case_only = from.to_string_lossy().to_lowercase() == to.to_string_lossy().to_lowercase();
    if to.exists() && !case_only {
        return Err(Error::Exists(to.display().to_string()));
    }
    ensure_parent(to)?;
    Ok(fs::rename(from, to)?)
}

pub fn copy_new(from: &Path, to: &Path) -> Result<()> {
    write_new(to, &fs::read(from)?)
}

/// Moves to the operating system's recycle bin; nothing is deleted permanently.
pub fn trash(path: &Path) -> Result<()> {
    trash::delete(path).map_err(|error| Error::Other(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_replaces_and_leaves_no_temp_files() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("sub/note.md");
        write_atomic(&note, b"one").unwrap();
        write_atomic(&note, b"two").unwrap();
        assert_eq!(read_text(&note).unwrap(), "two");
        assert_eq!(fs::read_dir(note.parent().unwrap()).unwrap().count(), 1);
    }

    #[test]
    fn write_text_detects_external_changes() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "external edit").unwrap();
        let result = write_text(&note, "mine", Some("what I read"));
        assert!(matches!(result, Err(Error::Conflict(_))));
        assert_eq!(read_text(&note).unwrap(), "external edit");
        write_text(&note, "mine", Some("external edit")).unwrap();
        assert_eq!(read_text(&note).unwrap(), "mine");
    }

    #[test]
    fn create_and_rename_never_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let (a, b) = (dir.path().join("a.md"), dir.path().join("b.md"));
        write_new(&a, b"a").unwrap();
        write_new(&b, b"b").unwrap();
        assert!(matches!(write_new(&a, b"x"), Err(Error::Exists(_))));
        assert!(matches!(rename(&a, &b), Err(Error::Exists(_))));
        rename(&a, &dir.path().join("A.md")).unwrap();
        assert_eq!(read_text(&b).unwrap(), "b");
    }

    #[test]
    fn list_skips_hidden_entries() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        write_new(&root.join("folder/note.md"), b"x").unwrap();
        write_new(&root.join(".obsidian/app.json"), b"{}").unwrap();
        let mut paths: Vec<_> = list(root).into_iter().map(|e| e.path).collect();
        paths.sort();
        assert_eq!(paths, ["folder", "folder/note.md"]);
    }

    #[test]
    fn trash_removes_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("aerium-trash-test.md");
        fs::write(&note, "x").unwrap();
        trash(&note).unwrap();
        assert!(!note.exists());
    }
}
