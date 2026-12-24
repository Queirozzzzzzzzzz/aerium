//! Turns vault-relative paths coming from the frontend into absolute paths that
//! are guaranteed to stay inside the vault. Every filesystem command goes through here.

use std::path::{Component, Path, PathBuf};

use crate::error::{Error, Result};

/// Directories that belong to other tools. Aerium may read them but never changes them.
const PROTECTED: [&str; 3] = [".obsidian", ".git", ".trash"];

fn is_valid_name(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        // Windows silently strips these, which would let ".obsidian." alias ".obsidian".
        && !name.ends_with(['.', ' '])
        && !name.chars().any(|c| c.is_control() || "\\/:*?\"<>|".contains(c))
}

fn is_protected(relative: &Path) -> bool {
    relative.components().next().is_some_and(|first| {
        let first = first.as_os_str().to_string_lossy().to_lowercase();
        PROTECTED.contains(&first.as_str())
    })
}

/// Canonical form of the deepest part of `path` that exists on disk.
fn canonical_ancestor(path: &Path) -> Result<PathBuf> {
    let mut current = path;
    loop {
        if current.symlink_metadata().is_ok() {
            return Ok(dunce::canonicalize(current)?);
        }
        current = current
            .parent()
            .ok_or_else(|| Error::InvalidPath(path.display().to_string()))?;
    }
}

/// Resolves a `/`-separated relative path inside `root` (which must be canonical).
pub fn resolve(root: &Path, relative: &str) -> Result<PathBuf> {
    let invalid = || Error::InvalidPath(relative.to_string());
    if !relative.split('/').all(is_valid_name) {
        return Err(invalid());
    }
    let joined = root.join(relative);
    if !joined.components().all(|c| !matches!(c, Component::ParentDir)) {
        return Err(invalid());
    }
    // Symlinks and junctions must not lead outside the vault.
    if !canonical_ancestor(&joined)?.starts_with(root) {
        return Err(invalid());
    }
    Ok(joined)
}

/// Like [`resolve`], but also refuses anything inside a protected directory.
pub fn resolve_writable(root: &Path, relative: &str) -> Result<PathBuf> {
    let path = resolve(root, relative)?;
    // The canonical check also catches 8.3 short names such as `OBSIDI~1`.
    let canonical = canonical_ancestor(&path)?;
    let protected = is_protected(Path::new(relative))
        || canonical.strip_prefix(root).is_ok_and(is_protected);
    if protected {
        return Err(Error::InvalidPath(relative.to_string()));
    }
    Ok(path)
}

/// `/`-separated path of `path` relative to `root`.
pub fn relative(root: &Path, path: &Path) -> Option<String> {
    let relative = path.strip_prefix(root).ok()?;
    let parts: Vec<_> = relative
        .components()
        .map(|c| c.as_os_str().to_string_lossy())
        .collect();
    (!parts.is_empty()).then(|| parts.join("/"))
}

/// Dot-files and dot-folders are not part of the vault's visible content.
pub fn is_hidden(relative: &str) -> bool {
    relative.split('/').any(|part| part.starts_with('.'))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vault() -> (tempfile::TempDir, PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(dir.path()).unwrap();
        (dir, root)
    }

    #[test]
    fn accepts_nested_and_missing_paths() {
        let (_dir, root) = vault();
        assert_eq!(resolve(&root, "a/b/Note.md").unwrap(), root.join("a/b/Note.md"));
    }

    #[test]
    fn rejects_escapes_and_malformed_names() {
        let (_dir, root) = vault();
        for bad in [
            "", "..", "../x", "a/../../x", "/etc/passwd", "C:/Windows", "C:x", "a\\..\\x",
            "a//b", "note.md:stream", "trailing.", "space ", "what?.md",
        ] {
            assert!(resolve(&root, bad).is_err(), "accepted {bad:?}");
        }
    }

    #[test]
    fn protects_foreign_config_directories() {
        let (_dir, root) = vault();
        std::fs::create_dir(root.join(".obsidian")).unwrap();
        for bad in [".obsidian", ".obsidian/app.json", ".Obsidian/app.json", ".git/config"] {
            assert!(resolve_writable(&root, bad).is_err(), "accepted {bad:?}");
        }
        assert!(resolve(&root, ".obsidian/app.json").is_ok());
        assert!(resolve_writable(&root, "notes/.obsidian-tips.md").is_ok());
    }

    #[cfg(windows)]
    #[test]
    fn rejects_junction_pointing_outside() {
        let (_dir, root) = vault();
        let (_outside_dir, outside) = vault();
        let link = root.join("link");
        let status = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&link)
            .arg(&outside)
            .output()
            .unwrap();
        assert!(status.status.success());
        assert!(resolve(&root, "link/secret.md").is_err());
    }
}
