use serde::{Deserialize, Serialize};

pub const PERSONAS: [&str; 10] = [
    "lewis",
    "chesterton",
    "augustine",
    "peter",
    "francis",
    "monica",
    "perpetua",
    "dorothy",
    "corrie",
    "mary",
];
pub const REACTIONS: [&str; 3] = ["heart", "question", "light"];

pub struct Limits;
impl Limits {
    pub const NOTES: usize = 200;
    pub const MEMBERS: usize = 24;
    pub const TOPICS: usize = 200;
    pub const ROOM_BYTES: usize = 1_800_000;
}

pub(crate) fn is_false(b: &bool) -> bool {
    !*b
}

/// An expected, client-facing rejection. Mirrors `CommandError` in the JS.
#[derive(Debug, Clone)]
pub struct CommandError {
    pub message: String,
    pub status: u16,
}

impl CommandError {
    pub fn new(message: impl Into<String>, status: u16) -> Self {
        CommandError { message: message.into(), status }
    }
}

impl std::fmt::Display for CommandError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}
impl std::error::Error for CommandError {}

/// The caller's verified identity (id + hashed secret).
#[derive(Debug, Clone)]
pub struct Identity {
    pub id: String,
    pub secret_hash: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Member {
    pub id: String,
    pub name: String,
    pub persona: String,
    #[serde(rename = "secretHash", default, skip_serializing_if = "Option::is_none")]
    pub secret_hash: Option<String>,
    #[serde(rename = "joinedAt", default, skip_serializing_if = "Option::is_none")]
    pub joined_at: Option<i64>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub sample: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Reactions {
    pub heart: Vec<String>,
    pub question: Vec<String>,
    pub light: Vec<String>,
}

impl Reactions {
    pub fn empty() -> Self {
        Reactions { heart: vec![], question: vec![], light: vec![] }
    }
    pub fn get_mut(&mut self, name: &str) -> Option<&mut Vec<String>> {
        match name {
            "heart" => Some(&mut self.heart),
            "question" => Some(&mut self.question),
            "light" => Some(&mut self.light),
            _ => None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Reply {
    pub id: String,
    #[serde(rename = "authorId")]
    pub author_id: String,
    pub body: String,
    #[serde(rename = "createdAt")]
    pub created_at: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Stroke {
    pub color: String,
    pub width: f64,
    pub points: Vec<[f64; 2]>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    #[serde(rename = "authorId")]
    pub author_id: String,
    pub kind: String,
    pub body: String,
    #[serde(rename = "createdAt")]
    pub created_at: i64,
    pub revision: i64,
    pub reactions: Reactions,
    pub replies: Vec<Reply>,
    #[serde(rename = "questionId", default, skip_serializing_if = "Option::is_none")]
    pub question_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub column: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drawing: Option<Vec<Stroke>>,
    #[serde(rename = "sketchLabels", default, skip_serializing_if = "is_false")]
    pub sketch_labels: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(rename = "editedAt", default, skip_serializing_if = "Option::is_none")]
    pub edited_at: Option<i64>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Series {
    pub id: String,
    pub n: i64,
    pub of: i64,
}

/// Member ids by answer, in the order they answered.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Attending {
    pub yes: Vec<String>,
    pub no: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Topic {
    pub id: String,
    pub title: String,
    pub date: String,
    #[serde(rename = "createdAt")]
    pub created_at: i64,
    pub notes: Vec<Note>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub place: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reading: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub series: Option<Series>,
    #[serde(rename = "noteColumns", default, skip_serializing_if = "Option::is_none")]
    pub note_columns: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attending: Option<Attending>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Theme {
    pub id: String,
    pub title: String,
    pub status: String,
    #[serde(rename = "createdAt")]
    pub created_at: i64,
    #[serde(rename = "authorId")]
    pub author_id: String,
    #[serde(rename = "topicId")]
    pub topic_id: Option<String>,
    #[serde(rename = "noteId")]
    pub note_id: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct State {
    pub version: i64,
    pub revision: i64,
    pub name: String,
    #[serde(rename = "createdAt")]
    pub created_at: i64,
    pub members: Vec<Member>,
    pub topics: Vec<Topic>,
    pub themes: Vec<Theme>,
    #[serde(rename = "updatedAt", default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<i64>,
    #[serde(rename = "arrangedBy", default, skip_serializing_if = "Option::is_none")]
    pub arranged_by: Option<String>,
}
