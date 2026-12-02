use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Branch {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDoc {
    pub id: String,
    pub name: String,
    pub status: String, // "ACTIVE" | "LOCKED" | "DRAFT"
    pub created_at: DateTime<Utc>,
    #[serde(default)]
    pub lectures_title: Option<String>,
    #[serde(default)]
    pub lectures_subtitle: Option<String>,
    #[serde(default)]
    pub exams_title: Option<String>,
    #[serde(default)]
    pub exams_subtitle: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserDoc {
    pub id: String,
    pub phone: String,
    pub full_name: String,
    pub branch_id: String,
    pub date_of_birth: Option<String>,
    pub password_hash: String,
    pub role: String,
    pub failed_login_count: u32,
    pub locked_until: Option<DateTime<Utc>>,
    pub active_session_id: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestionDoc {
    pub q_id: i32,
    pub content: String,
    pub options: Vec<String>,
    pub correct_answer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestionClient {
    pub q_id: i32,
    pub content: String,
    pub options: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamDoc {
    pub id: String,
    pub title: String,
    pub description: String,
    pub lecture_id: Option<String>,
    pub duration_minutes: i64,
    pub passing_score: i32,
    pub is_active: bool,
    pub questions: Vec<QuestionDoc>,
    #[serde(default)]
    pub batch_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceDoc {
    pub user_id: String,
    pub full_name: String,
    pub branch_id: String,
    pub date_str: String,
    pub first_login_at: DateTime<Utc>,
    pub last_active_at: DateTime<Utc>,
    pub ip_address: String,
    pub user_agent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudyProgressDoc {
    pub user_id: String,
    pub lecture_id: String,
    pub watched_seconds: i64,
    pub video_duration: i64,
    pub last_heartbeat: DateTime<Utc>,
    pub is_completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamSessionDoc {
    pub id: String,
    pub user_id: String,
    pub exam_id: String,
    pub start_time: DateTime<Utc>,
    pub expire_time: DateTime<Utc>,
    pub duration_minutes: i64,
    pub is_submitted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CertificateData {
    pub certificate_code: String,
    pub recipient_name: String,
    pub branch_name: String,
    pub exam_title: String,
    pub score: i32,
    pub status: String,
    pub issued_at: DateTime<Utc>,
    pub verification_url: String,
    pub qr_payload: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmissionDoc {
    pub id: String,
    pub user_id: String,
    pub exam_id: String,
    pub full_name: String,
    pub branch_id: String,
    pub branch_name: String,
    pub attendance_time: DateTime<Utc>,
    pub submit_time: DateTime<Utc>,
    pub answers: HashMap<String, String>,
    pub score: i32,
    pub ip_address: String,
    pub status: String,
    pub correct_count: usize,
    pub total_questions: usize,
    pub certificate_code: Option<String>,
    #[serde(default)]
    pub batch_id: Option<String>,
    pub certificate_hash: Option<String>,
    pub certificate_data: Option<CertificateData>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityLogDoc {
    pub id: String,
    pub timestamp: DateTime<Utc>,
    pub event_type: String,
    pub severity: String,
    pub user_id: Option<String>,
    pub phone_masked: String,
    pub ip_address: String,
    pub user_agent: String,
    pub details: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LectureDoc {
    pub id: String,
    pub order: i32,
    pub title: String,
    pub code: String,
    pub resolution_number: String,
    pub lecturer: String,
    pub duration_minutes: i64,
    pub description: String,
    pub video_url: String,
    pub key_points: Vec<String>,
    #[serde(default)]
    pub batch_id: Option<String>,
}
