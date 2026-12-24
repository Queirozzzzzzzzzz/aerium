//! Parallel full-text search. Query syntax and file filtering live in the
//! frontend; this only matches patterns against file names and contents.

use std::path::Path;

use rayon::prelude::*;
use regex::{Regex, RegexBuilder};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::error::{Error, Result};
use crate::vault::{fs_ops, paths, VaultState};

const MAX_LINES_PER_FILE: usize = 30;
const MAX_FILES: usize = 1000;
const SNIPPET_BEFORE: usize = 60;
const SNIPPET_LENGTH: usize = 220;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Query {
    /// Regex patterns that must all match.
    include: Vec<String>,
    /// Regex patterns that must not match.
    exclude: Vec<String>,
    case_sensitive: bool,
}

#[derive(Debug, Serialize)]
pub struct LineMatch {
    line: usize,
    text: String,
}

#[derive(Debug, Serialize)]
pub struct FileMatch {
    path: String,
    matches: Vec<LineMatch>,
}

fn compile(patterns: &[String], case_sensitive: bool) -> Result<Vec<Regex>> {
    patterns
        .iter()
        .map(|pattern| {
            RegexBuilder::new(pattern)
                .case_insensitive(!case_sensitive)
                .multi_line(true)
                .build()
                .map_err(|_| Error::Other(format!("Invalid search pattern: {pattern}")))
        })
        .collect()
}

/// The part of a long line around the first match.
fn snippet(line: &str, match_start: usize) -> String {
    let before = line[..match_start].chars().count();
    let skip = before.saturating_sub(SNIPPET_BEFORE);
    let text: String = line.chars().skip(skip).take(SNIPPET_LENGTH).collect();
    let prefix = if skip > 0 { "…" } else { "" };
    format!("{prefix}{text}")
}

fn match_file(name: &str, content: &str, include: &[Regex], exclude: &[Regex]) -> Option<Vec<LineMatch>> {
    let found = |regex: &Regex| regex.is_match(content) || regex.is_match(name);
    if !include.iter().all(found) || exclude.iter().any(found) {
        return None;
    }
    let matches = content
        .lines()
        .enumerate()
        .filter_map(|(index, line)| {
            let start = include.iter().filter_map(|r| r.find(line)).map(|m| m.start()).min()?;
            Some(LineMatch { line: index, text: snippet(line, start) })
        })
        .take(MAX_LINES_PER_FILE)
        .collect();
    Some(matches)
}

fn search_files(root: &Path, files: &[String], query: &Query) -> Result<Vec<FileMatch>> {
    let include = compile(&query.include, query.case_sensitive)?;
    let exclude = compile(&query.exclude, query.case_sensitive)?;
    let mut results: Vec<FileMatch> = files
        .par_iter()
        .filter_map(|path| {
            let content = fs_ops::read_text(&paths::resolve(root, path).ok()?).ok()?;
            let file_name = path.rsplit('/').next().unwrap_or(path);
            let name = file_name.strip_suffix(".md").unwrap_or(file_name);
            let matches = match_file(name, &content, &include, &exclude)?;
            Some(FileMatch { path: path.clone(), matches })
        })
        .collect();
    results.truncate(MAX_FILES);
    Ok(results)
}

#[tauri::command(async)]
pub fn search(
    state: State<VaultState>,
    vault: String,
    files: Vec<String>,
    query: Query,
) -> Result<Vec<FileMatch>> {
    search_files(&state.root(&vault)?, &files, &query)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(include: &[&str], exclude: &[&str]) -> Vec<FileMatch> {
        let dir = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(dir.path()).unwrap();
        std::fs::write(root.join("Water.md"), "clear blue\nfresh AIR here").unwrap();
        std::fs::write(root.join("Stone.md"), "grey and air").unwrap();
        let strings = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let query = Query { include: strings(include), exclude: strings(exclude), case_sensitive: false };
        search_files(&root, &strings(&["Water.md", "Stone.md"]), &query).unwrap()
    }

    #[test]
    fn matches_all_terms_case_insensitively_with_line_numbers() {
        let results = run(&["air", "blue"], &[]);
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].path, "Water.md");
        assert_eq!(results[0].matches.iter().map(|m| m.line).collect::<Vec<_>>(), [0, 1]);
    }

    #[test]
    fn excludes_terms_and_matches_file_names() {
        assert_eq!(run(&["air"], &["grey"]).len(), 1);
        assert_eq!(run(&["stone"], &[])[0].path, "Stone.md");
    }

    #[test]
    fn snippet_handles_multibyte_text() {
        let line = format!("{}match", "é".repeat(100));
        let start = line.find("match").unwrap();
        assert!(snippet(&line, start).contains("match"));
    }
}
