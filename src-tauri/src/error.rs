use std::fmt;

/// Error returned to the frontend as a plain string.
#[derive(Debug, PartialEq)]
pub enum Error {
    /// The path is not allowed (outside the vault, protected, or malformed).
    InvalidPath(String),
    /// The target already exists.
    Exists(String),
    /// The file changed on disk since it was last read.
    Conflict(String),
    Other(String),
}

pub type Result<T> = std::result::Result<T, Error>;

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::InvalidPath(path) => write!(f, "Invalid path: {path}"),
            Error::Exists(path) => write!(f, "Already exists: {path}"),
            Error::Conflict(path) => write!(f, "CONFLICT: {path} changed on disk"),
            Error::Other(message) => f.write_str(message),
        }
    }
}

impl From<std::io::Error> for Error {
    fn from(error: std::io::Error) -> Self {
        Error::Other(error.to_string())
    }
}

impl serde::Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}
