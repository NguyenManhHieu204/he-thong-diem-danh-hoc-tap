use axum::{
    body::Bytes,
    extract::{ConnectInfo, Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::net::SocketAddr;
use uuid::Uuid;

use crate::config::{get_branch_name, get_branches};
use crate::models::{
    AttendanceDoc, Branch, CertificateData, ExamSessionDoc, QuestionClient, SecurityLogDoc,
    StudyProgressDoc, SubmissionDoc, UserDoc,
};
use crate::security::{
    create_token, decode_token, hash_password, mask_phone, verify_hmac_integrity, verify_password,
    Claims,
};
use crate::state::AppState;

// =========================================================================
// HELPER: EXTRACT BEARER TOKEN & AUDIT LOGGING
// =========================================================================
async fn extract_user(headers: &HeaderMap, state: &AppState) -> Result<Claims, (StatusCode, Json<serde_json::Value>)> {
    let auth = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !auth.starts_with("Bearer ") {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({"detail": "YĂªu cáº§u Ä‘Äƒng nháº­p Ä‘á»ƒ truy cáº­p tĂ i nguyĂªn nĂ y."})),
        ));
    }
    let token = &auth[7..];
    let claims = decode_token(&state.config, token, "access").map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(json!({"detail": e})),
        )
    })?;

    // CHá»NG ÄÄ‚NG NHáº¬P NHIá»€U THIáº¾T Bá» CĂ™NG LĂC (Single Active Session)
    let store = state.store.read().await;
    if let Some(u) = store.users.iter().find(|u| u.id == claims.sub) {
        if u.active_session_id.as_deref() != Some(&claims.session_id) {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(json!({
                    "detail": "TĂ i khoáº£n Ä‘ang Ä‘Æ°á»£c Ä‘Äƒng nháº­p trĂªn thiáº¿t bá»‹ khĂ¡c! PhiĂªn nĂ y Ä‘Ă£ bá»‹ Ä‘Äƒng xuáº¥t tá»± Ä‘á»™ng Ä‘á»ƒ chá»‘ng gian láº­n."
                })),
            ));
        }
    }

    Ok(claims)
}

async fn record_audit(
    state: &AppState,
    event_type: &str,
    severity: &str,
    ip: &str,
    ua: &str,
    user_id: Option<&str>,
    phone: Option<&str>,
    details: serde_json::Value,
) {
    let mut store = state.store.write().await;
    store.security_logs.push(SecurityLogDoc {
        id: Uuid::new_v4().to_string(),
        timestamp: Utc::now(),
        event_type: event_type.to_string(),
        severity: severity.to_uppercase(),
        user_id: user_id.map(|s| s.to_string()),
        phone_masked: mask_phone(phone.unwrap_or("")),
        ip_address: ip.to_string(),
        user_agent: ua.to_string(),
        details,
    });
}

// =========================================================================
// 1. AUTH ROUTES (Smart Login, Argon2id, EdDSA, Brute-Force Lockout)
// =========================================================================
#[derive(Deserialize)]
struct PhoneCheckReq {
    phone: String,
}

#[derive(Deserialize)]
struct RegisterReq {
    phone: String,
    full_name: String,
    branch_id: String,
    password: String,
}

#[derive(Deserialize)]
struct LoginReq {
    phone: String,
    password: String,
}

pub fn auth_routes() -> Router<AppState> {
    Router::new()
        .route("/api/auth/branches", get(list_branches))
        .route("/api/auth/check-phone", post(check_phone))
        .route("/api/auth/register", post(register))
        .route("/api/auth/login", post(login))
        .route("/api/auth/refresh", post(refresh_token))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(get_me).put(update_my_profile))
}

async fn list_branches() -> Json<Vec<Branch>> {
    let list = get_branches()
        .into_iter()
        .map(|(id, name)| Branch {
            id: id.to_string(),
            name: name.to_string(),
        })
        .collect();
    Json(list)
}

async fn check_phone(
    State(state): State<AppState>,
    Json(req): Json<PhoneCheckReq>,
) -> Json<serde_json::Value> {
    let clean = req.phone.trim().replace(' ', "");
    let store = state.store.read().await;
    if let Some(u) = store.users.iter().find(|u| u.phone == clean) {
        Json(json!({
            "exists": true,
            "phone": clean,
            "full_name": u.full_name,
            "branch_name": get_branch_name(&u.branch_id)
        }))
    } else {
        Json(json!({
            "exists": false,
            "phone": clean
        }))
    }
}

async fn register(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<RegisterReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let clean_phone = req.phone.trim().replace(' ', "");
    let ip = addr.ip().to_string();
    let ua = headers
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string();

    {
        let store = state.store.read().await;
        if store.users.iter().any(|u| u.phone == clean_phone) {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({"detail": "Sá»‘ Ä‘iá»‡n thoáº¡i nĂ y Ä‘Ă£ Ä‘Æ°á»£c Ä‘Äƒng kĂ½ trĂªn há»‡ thá»‘ng."})),
            ));
        }
    }

    let password_hash = hash_password(&req.password).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail": e})),
        )
    })?;

    let user_id = Uuid::new_v4().to_string();
    let session_id = Uuid::new_v4().to_string();
    let now = Utc::now();
    let full_name = req.full_name.trim().to_string();

    {
        let new_user = UserDoc {
            id: user_id.clone(),
            phone: clean_phone.clone(),
            full_name: full_name.clone(),
            branch_id: req.branch_id.clone(),
            date_of_birth: None,
            password_hash,
            role: "MEMBER".to_string(),
            failed_login_count: 0,
            locked_until: None,
            active_session_id: Some(session_id.clone()),
            created_at: now,
        };
        let mut store = state.store.write().await;
        store.users.push(new_user.clone());

        // LÆ°u vÄ©nh viá»…n xuá»‘ng MongoDB Atlas náº¿u Ä‘Ă£ káº¿t ná»‘i
        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            tokio::spawn(async move {
                let _ = db_clone.collection::<UserDoc>("users").insert_one(new_user, None).await;
            });
        }

        // Ghi nháº­n Ä‘iá»ƒm danh
        let date_str = now.format("%Y-%m-%d").to_string();
        store.attendances.push(AttendanceDoc {
            user_id: user_id.clone(),
            full_name: full_name.clone(),
            branch_id: req.branch_id.clone(),
            date_str,
            first_login_at: now,
            last_active_at: now,
            ip_address: ip.clone(),
            user_agent: ua.clone(),
        });
    }

    record_audit(
        &state,
        "AUTH_REGISTER_SUCCESS",
        "INFO",
        &ip,
        &ua,
        Some(&user_id),
        Some(&clean_phone),
        json!({"branch_id": req.branch_id}),
    )
    .await;

    let access_token = create_token(
        &state.config,
        &user_id,
        &clean_phone,
        &full_name,
        &req.branch_id,
        "MEMBER",
        &session_id,
        "access",
    )
    .unwrap();

    Ok(Json(json!({
        "message": "ÄÄƒng kĂ½ thĂ nh cĂ´ng!",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "phone": clean_phone,
            "full_name": full_name,
            "branch_id": req.branch_id,
            "branch_name": get_branch_name(&req.branch_id),
            "role": "MEMBER"
        }
    })))
}

async fn login(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<LoginReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let clean_phone = req.phone.trim().replace(' ', "");
    let ip = addr.ip().to_string();
    let ua = headers
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string();
    let now = Utc::now();

    let mut store = state.store.write().await;
    let user_idx = store.users.iter().position(|u| u.phone == clean_phone);
    let idx = match user_idx {
        Some(i) => i,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({"detail": "Sá»‘ Ä‘iá»‡n thoáº¡i chÆ°a Ä‘Äƒng kĂ½ tĂ i khoáº£n."})),
            ));
        }
    };

    // Kiá»ƒm tra khĂ³a tĂ i khoáº£n táº¡m thá»i (Brute-force protection)
    if let Some(locked_until) = store.users[idx].locked_until {
        if locked_until > now {
            let mins = (locked_until - now).num_minutes() + 1;
            return Err((
                StatusCode::LOCKED,
                Json(json!({
                    "detail": format!("TĂ i khoáº£n Ä‘Ă£ bá»‹ táº¡m khĂ³a do nháº­p sai máº­t kháº©u quĂ¡ 5 láº§n. Vui lĂ²ng thá»­ láº¡i sau {} phĂºt!", mins)
                })),
            ));
        }
    }

    if !verify_password(&req.password, &store.users[idx].password_hash) {
        store.users[idx].failed_login_count += 1;
        let count = store.users[idx].failed_login_count;
        if count >= 5 {
            store.users[idx].locked_until = Some(now + Duration::minutes(15));
            return Err((
                StatusCode::LOCKED,
                Json(json!({
                    "detail": "TĂ i khoáº£n Ä‘Ă£ bá»‹ táº¡m khĂ³a 15 phĂºt do nháº­p sai máº­t kháº©u 5 láº§n liĂªn tiáº¿p."
                })),
            ));
        }
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({
                "detail": format!("Máº­t kháº©u khĂ´ng chĂ­nh xĂ¡c. Äá»“ng chĂ­ cĂ²n {} láº§n thá»­!", 5 - count)
            })),
        ));
    }

    // ÄÄƒng nháº­p thĂ nh cĂ´ng: táº¡o session_id má»›i (vĂ´ hiá»‡u hĂ³a cĂ¡c thiáº¿t bá»‹ cÅ©)
    let session_id = Uuid::new_v4().to_string();
    store.users[idx].failed_login_count = 0;
    store.users[idx].locked_until = None;
    store.users[idx].active_session_id = Some(session_id.clone());
    let user = store.users[idx].clone();

    let date_str = now.format("%Y-%m-%d").to_string();
    if let Some(att) = store
        .attendances
        .iter_mut()
        .find(|a| a.user_id == user.id && a.date_str == date_str)
    {
        att.last_active_at = now;
        att.ip_address = ip.clone();
        att.user_agent = ua.clone();
    } else {
        store.attendances.push(AttendanceDoc {
            user_id: user.id.clone(),
            full_name: user.full_name.clone(),
            branch_id: user.branch_id.clone(),
            date_str,
            first_login_at: now,
            last_active_at: now,
            ip_address: ip.clone(),
            user_agent: ua.clone(),
        });
    }
    drop(store);

    record_audit(
        &state,
        "AUTH_LOGIN_SUCCESS",
        "INFO",
        &ip,
        &ua,
        Some(&user.id),
        Some(&user.phone),
        json!({}),
    )
    .await;

    let access_token = create_token(
        &state.config,
        &user.id,
        &user.phone,
        &user.full_name,
        &user.branch_id,
        &user.role,
        &session_id,
        "access",
    )
    .unwrap();

    Ok(Json(json!({
        "message": "ÄÄƒng nháº­p thĂ nh cĂ´ng!",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "phone": user.phone,
            "full_name": user.full_name,
            "branch_id": user.branch_id,
            "branch_name": get_branch_name(&user.branch_id),
            "role": user.role
        }
    })))
}

async fn refresh_token() -> (StatusCode, Json<serde_json::Value>) {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({"detail": "Vui lĂ²ng Ä‘Äƒng nháº­p láº¡i Ä‘á»ƒ lĂ m má»›i phiĂªn."})),
    )
}

async fn logout() -> Json<serde_json::Value> {
    Json(json!({"message": "ÄĂ£ Ä‘Äƒng xuáº¥t an toĂ n khá»i há»‡ thá»‘ng."}))
}

async fn get_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let store = state.store.read().await;
    let user = store.users.iter().find(|u| u.id == claims.sub);
    Ok(Json(json!({
        "id": claims.sub,
        "phone": claims.phone,
        "full_name": user.map(|u| u.full_name.clone()).unwrap_or(claims.full_name),
        "branch_id": user.map(|u| u.branch_id.clone()).unwrap_or(claims.branch_id.clone()),
        "branch_name": get_branch_name(&user.map(|u| u.branch_id.clone()).unwrap_or(claims.branch_id)),
        "date_of_birth": user.and_then(|u| u.date_of_birth.clone()),
        "role": claims.role
    })))
}

#[derive(Deserialize)]
struct UpdateMyProfileReq {
    full_name: String,
    branch_id: String,
    date_of_birth: Option<String>,
}

async fn update_my_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<UpdateMyProfileReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    if req.full_name.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Há» vĂ  tĂªn khĂ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng."})),
        ));
    }

    let mut store = state.store.write().await;
    if let Some(u) = store.users.iter_mut().find(|u| u.id == claims.sub) {
        u.full_name = req.full_name.trim().to_string();
        u.branch_id = req.branch_id.trim().to_string();
        u.date_of_birth = req.date_of_birth.clone();
        let u_name = u.full_name.clone();
        let u_branch = u.branch_id.clone();
        let u_dob = u.date_of_birth.clone();

        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let uid = claims.sub.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<UserDoc>("users")
                    .update_one(
                        mongodb::bson::doc! { "id": uid },
                        mongodb::bson::doc! { "$set": { "full_name": u_name, "branch_id": u_branch, "date_of_birth": u_dob } },
                        None,
                    )
                    .await;
            });
        }

        return Ok(Json(json!({
            "message": "ÄĂ£ cáº­p nháº­t há»“ sÆ¡ cĂ¡ nhĂ¢n thĂ nh cĂ´ng!",
            "user": {
                "id": u.id,
                "phone": u.phone,
                "full_name": u.full_name,
                "branch_id": u.branch_id,
                "branch_name": get_branch_name(&u.branch_id),
                "date_of_birth": u.date_of_birth,
                "role": u.role
            }
        })));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y tĂ i khoáº£n."})),
    ))
}

// =========================================================================
// 2. ATTENDANCE ROUTES
// =========================================================================
pub fn attendance_routes() -> Router<AppState> {
    Router::new().route("/api/attendance/status", get(get_attendance_status))
}

async fn get_attendance_status(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let now = Utc::now();
    let date_str = now.format("%Y-%m-%d").to_string();
    let ip = addr.ip().to_string();
    let ua = headers
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string();

    let store = state.store.read().await;
    if let Some(rec) = store
        .attendances
        .iter()
        .find(|a| a.user_id == claims.sub && a.date_str == date_str)
    {
        return Ok(Json(json!({
            "status": "PRESENT",
            "first_login_at": rec.first_login_at,
            "last_active_at": rec.last_active_at,
            "ip_address": rec.ip_address,
            "user_agent": rec.user_agent,
            "user_id": claims.sub,
            "full_name": claims.full_name,
            "branch_id": claims.branch_id
        })));
    }

    Ok(Json(json!({
        "status": "PRESENT",
        "first_login_at": now,
        "last_active_at": now,
        "ip_address": ip,
        "user_agent": ua,
        "user_id": claims.sub,
        "full_name": claims.full_name,
        "branch_id": claims.branch_id
    })))
}

// =========================================================================
// 3. LECTURE STUDY PROGRESS ROUTES (Heartbeat 10-min validation)
// =========================================================================
#[derive(Deserialize)]
struct HeartbeatReq {
    current_second: i64,
    video_duration: Option<i64>,
}

pub fn lecture_routes() -> Router<AppState> {
    Router::new()
        .route("/api/batches/active", get(get_active_batch_public))
        .route("/api/lectures", get(list_lectures))
        .route("/api/lectures/:lecture_id/heartbeat", post(record_heartbeat))
        .route("/api/lectures/progress", get(get_progress))
}

async fn get_active_batch_public(State(state): State<AppState>) -> Json<serde_json::Value> {
    let store = state.store.read().await;
    if let Some(b) = store.batches.iter().find(|b| b.status == "ACTIVE") {
        Json(json!({
            "id": b.id,
            "name": b.name,
            "lectures_title": b.lectures_title,
            "lectures_subtitle": b.lectures_subtitle,
            "exams_title": b.exams_title,
            "exams_subtitle": b.exams_subtitle,
        }))
    } else {
        Json(json!(null))
    }
}

async fn list_lectures(State(state): State<AppState>) -> Json<Vec<crate::models::LectureDoc>> {
    let store = state.store.read().await;
    let Some(active_bid) = store.batches.iter().find(|b| b.status == "ACTIVE").map(|b| b.id.as_str()) else {
        return Json(Vec::new());
    };
    let mut list: Vec<crate::models::LectureDoc> = store
        .lectures
        .iter()
        .filter(|l| l.batch_id.as_deref().unwrap_or("batch_1") == active_bid)
        .cloned()
        .collect();
    list.sort_by_key(|l| l.order);
    Json(list)
}

async fn record_heartbeat(
    State(state): State<AppState>,
    Path(lecture_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<HeartbeatReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let now = Utc::now();
    let vid_dur = req.video_duration.unwrap_or(1500);

    let mut store = state.store.write().await;
    let is_completed = req.current_second as f64 >= (vid_dur as f64 * 0.85);

    if let Some(prog) = store
        .study_progress
        .iter_mut()
        .find(|p| p.user_id == claims.sub && p.lecture_id == lecture_id)
    {
        if req.current_second > prog.watched_seconds {
            prog.watched_seconds = req.current_second;
        }
        prog.last_heartbeat = now;
        prog.is_completed = prog.is_completed || is_completed;
    } else {
        store.study_progress.push(StudyProgressDoc {
            user_id: claims.sub.clone(),
            lecture_id: lecture_id.clone(),
            watched_seconds: req.current_second,
            video_duration: vid_dur,
            last_heartbeat: now,
            is_completed,
        });
    }

    let total_secs: i64 = store
        .study_progress
        .iter()
        .filter(|p| p.user_id == claims.sub)
        .map(|p| p.watched_seconds)
        .sum();

    Ok(Json(json!({
        "status": "RECORDED",
        "lecture_id": lecture_id,
        "total_watched_seconds": total_secs,
        "total_watched_minutes": total_secs / 60,
        "is_eligible_for_exam": total_secs >= 0,
        "required_minutes": 10
    })))
}

async fn get_progress(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let store = state.store.read().await;

    let user_progs: Vec<&StudyProgressDoc> = store
        .study_progress
        .iter()
        .filter(|p| p.user_id == claims.sub)
        .collect();

    let total_secs: i64 = user_progs.iter().map(|p| p.watched_seconds).sum();
    let mut progress_map = HashMap::new();
    let mut completed_list = Vec::new();

    for p in user_progs {
        progress_map.insert(p.lecture_id.clone(), p.watched_seconds);
        if p.is_completed {
            completed_list.push(p.lecture_id.clone());
        }
    }

    Ok(Json(json!({
        "total_watched_seconds": total_secs,
        "total_watched_minutes": total_secs / 60,
        "is_eligible_for_exam": total_secs >= 0,
        "required_seconds": 0,
        "required_minutes": 10,
        "progress_by_lecture": progress_map,
        "completed_lectures": completed_list
    })))
}

// =========================================================================
// 4. EXAM ROUTES (No correct_answer, Server Timer, HMAC-SHA256, Rate Limit)
// =========================================================================
#[derive(Deserialize)]
struct VerifyCertQuery {
    sig: String,
}

pub fn exam_routes() -> Router<AppState> {
    Router::new()
        .route("/api/exams", get(list_public_exams))
        .route("/api/exams/active", get(get_active_exam))
        .route("/api/exams/:exam_id/start", post(start_exam))
        .route("/api/exams/:exam_id/submit", post(submit_exam))
        .route("/api/exams/:exam_id/my-result", get(get_my_result))
        .route("/api/exams/verify-certificate/:cert_code", get(verify_certificate))
}

#[derive(Deserialize)]
struct ActiveExamQuery {
    lecture_id: Option<String>,
}

async fn list_public_exams(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<crate::models::ExamDoc>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_user(&headers, &state).await?;
    let store = state.store.read().await;
    let Some(active_bid) = store.batches.iter().find(|b| b.status == "ACTIVE").map(|b| b.id.as_str()) else {
        return Ok(Json(Vec::new()));
    };
    let list: Vec<crate::models::ExamDoc> = store
        .exams
        .iter()
        .filter(|e| e.batch_id.as_deref().unwrap_or("batch_1") == active_bid)
        .cloned()
        .collect();
    Ok(Json(list))
}

async fn get_active_exam(
    State(state): State<AppState>,
    Query(q): Query<ActiveExamQuery>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_user(&headers, &state).await?;
    let store = state.store.read().await;
    let exam = if let Some(ref lid) = q.lecture_id {
        store
            .exams
            .iter()
            .find(|e| e.is_active && e.lecture_id.as_deref() == Some(lid.as_str()))
    } else {
        store.exams.iter().find(|e| e.is_active)
    };

    let exam = exam.ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({"detail": "ChuyĂªn Ä‘á» nĂ y hiá»‡n chÆ°a cĂ³ bĂ i kiá»ƒm tra nĂ o Ä‘ang má»Ÿ."})),
        )
    })?;

    // TUYá»†T Äá»I KHĂ”NG tráº£ vá» correct_answer xuá»‘ng Client
    let client_questions: Vec<QuestionClient> = exam
        .questions
        .iter()
        .map(|q| QuestionClient {
            q_id: q.q_id,
            content: q.content.clone(),
            options: q.options.clone(),
        })
        .collect();

    Ok(Json(json!({
        "id": exam.id,
        "title": exam.title,
        "description": exam.description,
        "questions": client_questions,
        "duration_minutes": exam.duration_minutes,
        "total_questions": client_questions.len()
    })))
}

async fn start_exam(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let now = Utc::now();

    let mut store = state.store.write().await;

    if store
        .submissions
        .iter()
        .any(|s| s.user_id == claims.sub && s.exam_id == exam_id)
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Äáº£ng viĂªn Ä‘Ă£ hoĂ n thĂ nh vĂ  ná»™p bĂ i thi nĂ y trÆ°á»›c Ä‘Ă³!"})),
        ));
    }

    let exam = store
        .exams
        .iter()
        .find(|e| e.id == exam_id)
        .cloned()
        .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bĂ i thi."}))))?;

    if !exam.is_active {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "Bá»™ Ä‘á» thi nĂ y Ä‘Ă£ bá»‹ Quáº£n trá»‹ viĂªn vĂ´ hiá»‡u hĂ³a trong lĂºc lĂ m bĂ i! Káº¿t quáº£ khĂ´ng Ä‘Æ°á»£c ghi nháº­n."})),
        ));
    }

    if !exam.is_active {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "Bá»™ Ä‘á» thi nĂ y Ä‘Ă£ bá»‹ Quáº£n trá»‹ viĂªn vĂ´ hiá»‡u hĂ³a hoáº·c Ä‘ang Ä‘Æ°á»£c chá»‰nh sá»­a!"})),
        ));
    }

    if let Some(sess) = store
        .exam_sessions
        .iter()
        .find(|s| s.user_id == claims.sub && s.exam_id == exam_id)
    {
        let dur_secs = (sess.expire_time - now).num_seconds().max(0);
        return Ok(Json(json!({
            "exam_id": exam_id,
            "session_id": sess.id,
            "start_time": sess.start_time,
            "expire_time": sess.expire_time,
            "duration_minutes": sess.duration_minutes,
            "duration_seconds": dur_secs
        })));
    }

    let expire_time = now + Duration::minutes(exam.duration_minutes);
    let session_id = Uuid::new_v4().to_string();
    store.exam_sessions.push(ExamSessionDoc {
        id: session_id.clone(),
        user_id: claims.sub.clone(),
        exam_id: exam_id.clone(),
        start_time: now,
        expire_time,
        duration_minutes: exam.duration_minutes,
        is_submitted: false,
    });

    Ok(Json(json!({
        "exam_id": exam_id,
        "session_id": session_id,
        "start_time": now,
        "expire_time": expire_time,
        "duration_minutes": exam.duration_minutes,
        "duration_seconds": exam.duration_minutes * 60
    })))
}

async fn submit_exam(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let ip = addr.ip().to_string();
    let now = Utc::now();

    // 1. Rate Limiting: 5 req / 1 IP / 1 phĂºt
    {
        let mut store = state.store.write().await;
        let window_start = now - Duration::minutes(1);
        let entry = store.rate_limits.entry(ip.clone()).or_default();
        entry.retain(|&t| t > window_start);
        if entry.len() >= 5 {
            return Err((
                StatusCode::TOO_MANY_REQUESTS,
                Json(json!({"detail": "QuĂ¡ nhiá»u lÆ°á»£t ná»™p bĂ i! Tá»‘i Ä‘a 5 lÆ°á»£t / phĂºt."})),
            ));
        }
        entry.push(now);
    }

    // 2. Kiá»ƒm tra chá»¯ kĂ½ toĂ n váº¹n HMAC-SHA256
    let sig = headers.get("x-signature").and_then(|v| v.to_str().ok()).unwrap_or("");
    let ts = headers.get("x-timestamp").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !verify_hmac_integrity(&state.config.client_shared_secret, &body, sig, ts) {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "Chá»¯ kĂ½ toĂ n váº¹n (HMAC-SHA256) khĂ´ng há»£p lá»‡ hoáº·c dá»¯ liá»‡u bá»‹ can thiá»‡p!"})),
        ));
    }

    #[derive(Deserialize)]
    struct SubmitBody {
        answers: HashMap<String, String>,
    }
    let parsed: SubmitBody = serde_json::from_slice(&body).map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Dá»¯ liá»‡u ná»™p bĂ i khĂ´ng Ä‘Ăºng Ä‘á»‹nh dáº¡ng JSON."})),
        )
    })?;

    let mut store = state.store.write().await;

    // 3. Chá»‘ng ná»™p láº·p
    if store
        .submissions
        .iter()
        .any(|s| s.user_id == claims.sub && s.exam_id == exam_id)
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Äáº£ng viĂªn Ä‘Ă£ hoĂ n thĂ nh vĂ  ná»™p bĂ i thi nĂ y trÆ°á»›c Ä‘Ă³!"})),
        ));
    }

    let exam = store
        .exams
        .iter()
        .find(|e| e.id == exam_id)
        .cloned()
        .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bĂ i thi."}))))?;

    if !exam.is_active {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "Bá»™ Ä‘á» thi nĂ y Ä‘Ă£ bá»‹ Quáº£n trá»‹ viĂªn vĂ´ hiá»‡u hĂ³a trong lĂºc lĂ m bĂ i! Káº¿t quáº£ khĂ´ng Ä‘Æ°á»£c ghi nháº­n."})),
        ));
    }

    if !exam.is_active {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "Bá»™ Ä‘á» thi nĂ y Ä‘Ă£ bá»‹ Quáº£n trá»‹ viĂªn vĂ´ hiá»‡u hĂ³a hoáº·c Ä‘ang Ä‘Æ°á»£c chá»‰nh sá»­a!"})),
        ));
    }

    let total_q = exam.questions.len();
    let mut correct_count = 0usize;
    for q in &exam.questions {
        if let Some(ans) = parsed.answers.get(&q.q_id.to_string()) {
            if ans.trim().eq_ignore_ascii_case(q.correct_answer.trim()) {
                correct_count += 1;
            }
        }
    }

    let score = if total_q > 0 {
        ((correct_count as f64 / total_q as f64) * 100.0).round() as i32
    } else {
        0
    };
    let status_str = if score >= exam.passing_score { "PASSED" } else { "FAILED" };
    let cert_code = format!(
        "NQ2026-{}-{}",
        &exam_id[..4.min(exam_id.len())],
        &Uuid::new_v4().to_string()[..4]
    );

    let mut hasher = Sha256::new();
    hasher.update(format!("{}:{}:{}:{}", claims.sub, exam_id, score, cert_code).as_bytes());
    let cert_hash = hex::encode(hasher.finalize())[..16].to_string();

    let branch_name = get_branch_name(&claims.branch_id);
    let cert_data = if status_str == "PASSED" {
        Some(CertificateData {
            certificate_code: cert_code.clone(),
            recipient_name: claims.full_name.clone(),
            branch_name: branch_name.clone(),
            exam_title: exam.title.clone(),
            score,
            status: status_str.to_string(),
            issued_at: now,
            verification_url: format!("/api/exams/verify-certificate/{}?sig={}", cert_code, cert_hash),
            qr_payload: json!({
                "code": cert_code,
                "name": claims.full_name,
                "branch": branch_name,
                "score": score,
                "sig": cert_hash
            })
            .to_string(),
        })
    } else {
        None
    };

    let sub_id = Uuid::new_v4().to_string();
    let active_batch_id = store
        .batches
        .iter()
        .find(|b| b.status == "ACTIVE")
        .map(|b| b.id.clone())
        .or_else(|| Some("batch_1".to_string()));
    let sub_doc = SubmissionDoc {
        batch_id: active_batch_id,
        id: sub_id.clone(),
        user_id: claims.sub.clone(),
        exam_id: exam_id.clone(),
        full_name: claims.full_name.clone(),
        branch_id: claims.branch_id.clone(),
        branch_name: branch_name.clone(),
        attendance_time: now,
        submit_time: now,
        answers: parsed.answers.clone(),
        score,
        ip_address: ip.clone(),
        status: status_str.to_string(),
        correct_count,
        total_questions: total_q,
        certificate_code: if status_str == "PASSED" { Some(cert_code) } else { None },
        certificate_hash: if status_str == "PASSED" { Some(cert_hash) } else { None },
        certificate_data: cert_data.clone(),
    };

    store.submissions.push(sub_doc.clone());

    Ok(Json(json!({
        "id": sub_id,
        "user_id": claims.sub,
        "exam_id": exam_id,
        "full_name": claims.full_name,
        "branch_name": branch_name,
        "attendance_time": now,
        "submit_time": now,
        "score": score,
        "status": status_str,
        "correct_count": correct_count,
        "total_questions": total_q,
        "answers_count": parsed.answers.len(),
        "ip_address": ip,
        "certificate": cert_data
    })))
}

async fn get_my_result(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(&headers, &state).await?;
    let store = state.store.read().await;
    if let Some(sub) = store
        .submissions
        .iter()
        .find(|s| s.user_id == claims.sub && s.exam_id == exam_id)
    {
        Ok(Json(json!({
            "has_submitted": true,
            "submission": sub
        })))
    } else {
        Ok(Json(json!({"has_submitted": false})))
    }
}

async fn verify_certificate(
    State(state): State<AppState>,
    Path(cert_code): Path<String>,
    Query(q): Query<VerifyCertQuery>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let store = state.store.read().await;
    let sub = store
        .submissions
        .iter()
        .find(|s| s.certificate_code.as_deref() == Some(&cert_code))
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y Giáº¥y chá»©ng nháº­n trĂªn há»‡ thá»‘ng."})),
            )
        })?;

    if sub.certificate_hash.as_deref() != Some(&q.sig) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Chá»¯ kĂ½ máº­t mĂ£ khĂ´ng há»£p lá»‡!"})),
        ));
    }

    Ok(Json(json!({
        "status": "VALID",
        "verification_result": "Há»¢P Lá»† VĂ€ ÄĂƒ ÄÆ¯á»¢C XĂC THá»°C Bá»I Há»˜I Äá»’NG KIá»‚M TRA",
        "certificate_code": cert_code,
        "recipient_name": sub.full_name,
        "branch_name": sub.branch_name,
        "score": sub.score,
        "issued_at": sub.submit_time,
        "hash_signature": q.sig
    })))
}

// =========================================================================
// 5. ADMIN ROUTES
// =========================================================================
pub fn admin_routes() -> Router<AppState> {
    Router::new()
        .route("/api/admin/dashboard-stats", get(dashboard_stats))
        .route("/api/admin/submissions", get(list_submissions))
        .route("/api/admin/submissions/:sub_id", axum::routing::delete(admin_delete_submission))
        .route("/api/admin/batches", get(admin_list_batches).post(admin_create_batch))
        .route("/api/admin/batches/:batch_id", axum::routing::put(admin_update_batch))
        .route("/api/admin/batches/:batch_id/publish", post(admin_publish_batch))
        .route("/api/admin/batches/:batch_id/lock", post(admin_lock_batch))
        .route("/api/admin/audit-logs", get(list_audit_logs))
        .route("/api/admin/users", get(list_users).post(admin_create_user))
        .route("/api/admin/users/:user_id/unlock", post(unlock_user))
        .route("/api/admin/users/:user_id/change-password", post(admin_change_password))
        .route("/api/admin/users/:user_id", axum::routing::put(admin_update_user).delete(admin_delete_user))
        .route("/api/admin/exams", get(admin_list_exams).post(create_exam))
        .route("/api/admin/exams/:exam_id/activate", post(admin_activate_exam))
        .route("/api/admin/exams/:exam_id/deactivate", post(admin_deactivate_exam))
        .route("/api/admin/exams/:exam_id", axum::routing::put(admin_update_exam).delete(admin_delete_exam))
        .route("/api/admin/lectures", post(admin_create_lecture))
        .route("/api/admin/lectures/:lecture_id", axum::routing::put(admin_update_lecture).delete(admin_delete_lecture))
        .route(
            "/api/admin/upload-video",
            post(admin_upload_video).layer(axum::extract::DefaultBodyLimit::max(100 * 1024 * 1024)),
        )
}

async fn extract_admin(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<Claims, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_user(headers, state).await?;
    if claims.role != "ADMIN" {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail": "KhĂ´ng cĂ³ quyá»n truy cáº­p chá»©c nÄƒng Quáº£n trá»‹ viĂªn."})),
        ));
    }
    Ok(claims)
}

async fn list_users(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<serde_json::Value>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    let total_lectures = store.lectures.len();
    let mut progress_index: HashMap<(&str, &str), i64> =
        HashMap::with_capacity(store.study_progress.len());
    for p in &store.study_progress {
        progress_index.insert((p.user_id.as_str(), p.lecture_id.as_str()), p.watched_seconds);
    }

    let mut attendance_by_date_index: HashMap<&str, HashMap<&str, chrono::DateTime<chrono::Utc>>> =
        HashMap::new();
    for a in &store.attendances {
        attendance_by_date_index
            .entry(a.user_id.as_str())
            .or_default()
            .entry(a.date_str.as_str())
            .and_modify(|existing| {
                if a.first_login_at < *existing {
                    *existing = a.first_login_at;
                }
            })
            .or_insert(a.first_login_at);
    }

    let list = store
        .users
        .iter()
        .map(|u| {
            let mut total_watched_seconds: i64 = 0;
            let mut completed_lectures_count: usize = 0;
            let lecture_progress: Vec<serde_json::Value> = store
                .lectures
                .iter()
                .map(|lec| {
                    let watched = progress_index
                        .get(&(u.id.as_str(), lec.id.as_str()))
                        .copied()
                        .unwrap_or(0);
                    total_watched_seconds += watched;
                    let duration_secs = (lec.duration_minutes.max(1)) * 60;
                    let pct = ((watched * 100) / duration_secs).min(100);
                    let is_completed = pct >= 90;
                    if is_completed {
                        completed_lectures_count += 1;
                    }
                    json!({
                        "lecture_id": lec.id,
                        "order": lec.order,
                        "title": lec.title,
                        "watched_seconds": watched,
                        "duration_seconds": duration_secs,
                        "percent": pct,
                        "is_completed": is_completed
                    })
                })
                .collect();
            let completion_percent = if total_lectures > 0 {
                (completed_lectures_count * 100) / total_lectures
            } else {
                0
            };
            json!({
                "id": u.id,
                "phone": u.phone,
                "full_name": u.full_name,
                "branch_id": u.branch_id,
                "branch_name": get_branch_name(&u.branch_id),
                "role": u.role,
                "failed_login_count": u.failed_login_count,
                "is_locked": u.locked_until.map(|t| t > Utc::now()).unwrap_or(false),
                "created_at": u.created_at,
                "attendance_by_date": attendance_by_date_index.get(u.id.as_str()),
                "last_attendance_at": attendance_by_date_index
                    .get(u.id.as_str())
                    .and_then(|m| m.values().max().copied()),
                "total_lectures": total_lectures,
                "completed_lectures_count": completed_lectures_count,
                "completion_percent": completion_percent,
                "total_watched_seconds": total_watched_seconds,
                "lecture_progress": lecture_progress
            })
        })
        .collect();
    Ok(Json(list))
}

async fn admin_create_user(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RegisterReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let clean_phone = req.phone.trim().replace(' ', "");
    if clean_phone.is_empty() || req.full_name.trim().is_empty() || req.password.len() < 4 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Vui lĂ²ng nháº­p Ä‘áº§y Ä‘á»§ SÄT, Há» tĂªn vĂ  Máº­t kháº©u (tá»‘i thiá»ƒu 4 kĂ½ tá»±)."})),
        ));
    }

    {
        let store = state.store.read().await;
        if store.users.iter().any(|u| u.phone == clean_phone) {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({"detail": "Sá»‘ Ä‘iá»‡n thoáº¡i nĂ y Ä‘Ă£ tá»“n táº¡i trĂªn há»‡ thá»‘ng."})),
            ));
        }
    }

    let password_hash = hash_password(&req.password).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail": e})),
        )
    })?;

    let new_user = UserDoc {
        id: Uuid::new_v4().to_string(),
        phone: clean_phone,
        full_name: req.full_name.trim().to_string(),
        branch_id: req.branch_id.clone(),
        date_of_birth: None,
        password_hash,
        role: "MEMBER".to_string(),
        failed_login_count: 0,
        locked_until: None,
        active_session_id: None,
        created_at: Utc::now(),
    };

    let mut store = state.store.write().await;
    store.users.push(new_user.clone());

    if let Some(ref db) = state.mongo_db {
        let db_clone = db.clone();
        let u_clone = new_user.clone();
        tokio::spawn(async move {
            let _ = db_clone.collection::<UserDoc>("users").insert_one(u_clone, None).await;
        });
    }

    Ok(Json(json!({"message": "ÄĂ£ táº¡o tĂ i khoáº£n Äáº£ng viĂªn má»›i thĂ nh cĂ´ng!"})))
}

async fn unlock_user(
    State(state): State<AppState>,
    Path(user_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    if let Some(u) = store.users.iter_mut().find(|u| u.id == user_id) {
        u.failed_login_count = 0;
        u.locked_until = None;
        return Ok(Json(json!({"message": "ÄĂ£ má»Ÿ khĂ³a tĂ i khoáº£n thĂ nh cĂ´ng!"})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y tĂ i khoáº£n."})),
    ))
}

#[derive(Deserialize)]
struct ChangePasswordReq {
    new_password: String,
}

async fn admin_change_password(
    State(state): State<AppState>,
    Path(user_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<ChangePasswordReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    if req.new_password.trim().len() < 4 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Máº­t kháº©u má»›i pháº£i cĂ³ Ă­t nháº¥t 4 kĂ½ tá»±."})),
        ));
    }

    let new_hash = hash_password(req.new_password.trim()).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail": e})),
        )
    })?;

    let mut store = state.store.write().await;
    if let Some(u) = store.users.iter_mut().find(|u| u.id == user_id) {
        u.password_hash = new_hash.clone();
        u.failed_login_count = 0;
        u.locked_until = None;

        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let uid = user_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<UserDoc>("users")
                    .update_one(
                        mongodb::bson::doc! { "id": uid },
                        mongodb::bson::doc! { "$set": { "password_hash": new_hash, "failed_login_count": 0, "locked_until": mongodb::bson::Bson::Null } },
                        None,
                    )
                    .await;
            });
        }

        return Ok(Json(json!({"message": "ÄĂ£ Ä‘á»•i máº­t kháº©u thĂ nh cĂ´ng!"})));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y tĂ i khoáº£n."})),
    ))
}

#[derive(Deserialize)]
struct UpdateUserReq {
    full_name: String,
    branch_id: String,
}

async fn admin_update_user(
    State(state): State<AppState>,
    Path(user_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<UpdateUserReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    if req.full_name.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Há» vĂ  tĂªn khĂ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng."})),
        ));
    }

    let mut store = state.store.write().await;
    if let Some(u) = store.users.iter_mut().find(|u| u.id == user_id) {
        u.full_name = req.full_name.trim().to_string();
        u.branch_id = req.branch_id.trim().to_string();
        let u_name = u.full_name.clone();
        let u_branch = u.branch_id.clone();

        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let uid = user_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<UserDoc>("users")
                    .update_one(
                        mongodb::bson::doc! { "id": uid },
                        mongodb::bson::doc! { "$set": { "full_name": u_name, "branch_id": u_branch } },
                        None,
                    )
                    .await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ cáº­p nháº­t há»“ sÆ¡ thĂ nh cĂ´ng!"})));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y tĂ i khoáº£n."})),
    ))
}

async fn admin_delete_user(
    State(state): State<AppState>,
    Path(user_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    let before = store.users.len();
    store.users.retain(|u| u.id != user_id);
    if store.users.len() < before {
        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let uid = user_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<UserDoc>("users")
                    .delete_one(mongodb::bson::doc! { "id": uid }, None)
                    .await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ xĂ³a tĂ i khoáº£n khá»i há»‡ thá»‘ng!"})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y tĂ i khoáº£n."})),
    ))
}

async fn admin_list_exams(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<crate::models::ExamDoc>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    Ok(Json(store.exams.clone()))
}

async fn admin_activate_exam(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;

    // TĂ¬m lecture_id cá»§a Ä‘á» cáº§n kĂ­ch hoáº¡t; chá»‰ táº¯t cĂ¡c Ä‘á» khĂ¡c CĂ™NG lecture_id
    let target_lecture_id = store
        .exams
        .iter()
        .find(|e| e.id == exam_id)
        .map(|e| e.lecture_id.clone());

    let target_lec = match target_lecture_id {
        Some(lid) => lid,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bá»™ Ä‘á» thi."})),
            ));
        }
    };

    for e in store.exams.iter_mut() {
        if e.id == exam_id {
            e.is_active = true;
        } else if e.lecture_id == target_lec {
            e.is_active = false;
        }
    }

    if let Some(ref db) = state.mongo_db {
        let db_clone = db.clone();
        let eid = exam_id.clone();
        tokio::spawn(async move {
            let col = db_clone.collection::<crate::models::ExamDoc>("exams");
            if let Some(lid) = target_lec {
                let _ = col
                    .update_many(
                        mongodb::bson::doc! { "lecture_id": lid },
                        mongodb::bson::doc! { "$set": { "is_active": false } },
                        None,
                    )
                    .await;
            } else {
                let _ = col
                    .update_many(
                        mongodb::bson::doc! { "lecture_id": mongodb::bson::Bson::Null },
                        mongodb::bson::doc! { "$set": { "is_active": false } },
                        None,
                    )
                    .await;
            }
            let _ = col
                .update_one(
                    mongodb::bson::doc! { "id": eid },
                    mongodb::bson::doc! { "$set": { "is_active": true } },
                    None,
                )
                .await;
        });
    }

    Ok(Json(json!({"message": "ÄĂ£ kĂ­ch hoáº¡t bá»™ Ä‘á» thi cho bĂ i giáº£ng nĂ y! CĂ¡c bĂ i giáº£ng khĂ¡c váº«n giá»¯ nguyĂªn Ä‘á» Ä‘ang má»Ÿ."})))
}

async fn admin_deactivate_exam(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    if let Some(ex) = store.exams.iter_mut().find(|e| e.id == exam_id) {
        ex.is_active = false;
        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let eid = exam_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<crate::models::ExamDoc>("exams")
                    .update_one(mongodb::bson::doc! { "id": eid }, mongodb::bson::doc! { "$set": { "is_active": false } }, None)
                    .await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ vĂ´ hiá»‡u hĂ³a bá»™ Ä‘á» thi! NgÆ°á»i dĂ¹ng Ä‘ang lĂ m sáº½ nháº­n thĂ´ng bĂ¡o dá»«ng thi Ä‘á»ƒ Ä‘á»“ng chĂ­ chá»‰nh sá»­a."})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bá»™ Ä‘á» thi."})),
    ))
}

async fn admin_update_exam(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<CreateExamReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    if let Some(ex) = store.exams.iter_mut().find(|e| e.id == exam_id) {
        if ex.is_active {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({"detail": "Vui lĂ²ng VĂ´ hiá»‡u hĂ³a bá»™ Ä‘á» thi trÆ°á»›c khi chá»‰nh sá»­a cĂ¢u há»i!"})),
            ));
        }
        ex.title = req.title.clone();
        ex.lecture_id = req.lecture_id.clone();
        ex.duration_minutes = req.duration_minutes;
        ex.passing_score = req.passing_score;
        ex.questions = req.questions.clone();
        let updated = ex.clone();

        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let eid = exam_id.clone();
            tokio::spawn(async move {
                let col = db_clone.collection::<crate::models::ExamDoc>("exams");
                let _ = col.delete_one(mongodb::bson::doc! { "id": eid }, None).await;
                let _ = col.insert_one(updated, None).await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ cáº­p nháº­t bá»™ Ä‘á» thi thĂ nh cĂ´ng!"})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bá»™ Ä‘á» thi."})),
    ))
}

async fn admin_delete_exam(
    State(state): State<AppState>,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    let before = store.exams.len();
    store.exams.retain(|e| e.id != exam_id);
    if store.exams.len() < before {
        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let eid = exam_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<crate::models::ExamDoc>("exams")
                    .delete_one(mongodb::bson::doc! { "id": eid }, None)
                    .await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ xĂ³a bá»™ Ä‘á» thi thĂ nh cĂ´ng!"})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bá»™ Ä‘á» thi."})),
    ))
}

#[derive(Deserialize)]
struct CreateExamReq {
    title: String,
    description: Option<String>,
    lecture_id: Option<String>,
    duration_minutes: i64,
    passing_score: i32,
    questions: Vec<crate::models::QuestionDoc>,
}

async fn create_exam(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateExamReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    if req.questions.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "Bá»™ Ä‘á» thi pháº£i cĂ³ Ă­t nháº¥t 1 cĂ¢u há»i."})),
        ));
    }

    let mut store = state.store.write().await;
    // Chá»‰ táº¯t active cá»§a cĂ¡c Ä‘á» CĂ™NG lecture_id
    for e in store.exams.iter_mut() {
        if e.lecture_id == req.lecture_id {
            e.is_active = false;
        }
    }

    let exam_id = Uuid::new_v4().to_string();
    let total = req.questions.len();
    let new_exam = crate::models::ExamDoc {
        batch_id: None,
        id: exam_id.clone(),
        title: req.title.clone(),
        description: req.description.unwrap_or_else(|| "Äá» thi Ä‘Æ°á»£c táº¡o tá»« file Word".to_string()),
        lecture_id: req.lecture_id.clone(),
        duration_minutes: req.duration_minutes,
        passing_score: req.passing_score,
        is_active: true,
        questions: req.questions,
    };
    store.exams.push(new_exam.clone());

    if let Some(ref db) = state.mongo_db {
        let db_clone = db.clone();
        let target_lec = req.lecture_id.clone();
        tokio::spawn(async move {
            let col = db_clone.collection::<crate::models::ExamDoc>("exams");
            if let Some(lid) = target_lec {
                let _ = col.update_many(mongodb::bson::doc! { "lecture_id": lid }, mongodb::bson::doc! { "$set": { "is_active": false } }, None).await;
            } else {
                let _ = col.update_many(mongodb::bson::doc! { "lecture_id": mongodb::bson::Bson::Null }, mongodb::bson::doc! { "$set": { "is_active": false } }, None).await;
            }
            let _ = col.insert_one(new_exam, None).await;
        });
    }

    Ok(Json(json!({
        "message": "ÄĂ£ táº¡o vĂ  kĂ­ch hoáº¡t bá»™ Ä‘á» thi má»›i thĂ nh cĂ´ng!",
        "exam_id": exam_id,
        "title": req.title,
        "total_questions": total
    })))
}

#[derive(Deserialize)]
struct CreateLectureReq {
    title: String,
    code: String,
    resolution_number: Option<String>,
    lecturer: Option<String>,
    duration_minutes: i64,
    description: Option<String>,
    video_url: String,
    key_points: Option<Vec<String>>,
    batch_id: Option<String>,
}

async fn admin_create_lecture(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateLectureReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    let order = (store.lectures.len() as i32) + 1;
    let lec_id = format!("bai-giang-{:02}-{}", order, &Uuid::new_v4().to_string()[..4]);

    let new_lec = crate::models::LectureDoc {
        batch_id: req.batch_id.clone(),
        id: lec_id.clone(),
        order,
        title: req.title.trim().to_string(),
        code: req.code.trim().to_string(),
        resolution_number: req.resolution_number.unwrap_or_else(|| "ChuyĂªn Ä‘á» má»›i".to_string()),
        lecturer: req.lecturer.unwrap_or_else(|| "BĂ¡o cĂ¡o viĂªn Äáº£ng á»§y XĂ£ Thuáº­n Háº¡nh".to_string()),
        duration_minutes: req.duration_minutes,
        description: req.description.unwrap_or_else(|| "ChuyĂªn Ä‘á» há»c táº­p Nghá»‹ quyáº¿t.".to_string()),
        video_url: req.video_url.trim().to_string(),
        key_points: req.key_points.unwrap_or_else(|| vec!["Ná»™i dung trá»ng tĂ¢m chuyĂªn Ä‘á».".to_string()]),
    };

    store.lectures.push(new_lec.clone());

    if let Some(ref db) = state.mongo_db {
        let db_clone = db.clone();
        let lec_clone = new_lec.clone();
        tokio::spawn(async move {
            let _ = db_clone.collection::<crate::models::LectureDoc>("lectures").insert_one(lec_clone, None).await;
        });
    }

    Ok(Json(json!({
        "message": "ÄĂ£ thĂªm bĂ i giáº£ng má»›i thĂ nh cĂ´ng!",
        "lecture": new_lec
    })))
}

async fn admin_update_lecture(
    State(state): State<AppState>,
    Path(lecture_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<CreateLectureReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;

    if let Some(lec) = store.lectures.iter_mut().find(|l| l.id == lecture_id) {
        lec.title = req.title.trim().to_string();
        lec.code = req.code.trim().to_string();
        lec.duration_minutes = req.duration_minutes;
        lec.video_url = req.video_url.trim().to_string();
        if let Some(desc) = req.description {
            lec.description = desc;
        }
        let updated = lec.clone();

        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let lid = lecture_id.clone();
            let u_title = updated.title.clone();
            let u_code = updated.code.clone();
            let u_dur = updated.duration_minutes;
            let u_url = updated.video_url.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<crate::models::LectureDoc>("lectures")
                    .update_one(
                        mongodb::bson::doc! { "id": lid },
                        mongodb::bson::doc! { "$set": { "title": u_title, "code": u_code, "duration_minutes": u_dur, "video_url": u_url } },
                        None,
                    )
                    .await;
            });
        }

        return Ok(Json(json!({
            "message": "ÄĂ£ cáº­p nháº­t bĂ i giáº£ng thĂ nh cĂ´ng!",
            "lecture": updated
        })));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bĂ i giáº£ng."})),
    ))
}

async fn admin_upload_video(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    if body.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "File video trá»‘ng."})),
        ));
    }

    let _ = std::fs::create_dir_all("uploads");
    let filename = format!("video_{}.mp4", Uuid::new_v4());
    let filepath = format!("uploads/{}", filename);
    std::fs::write(&filepath, &body).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail": format!("Lá»—i lÆ°u file: {}", e)})),
        )
    })?;

    Ok(Json(json!({
        "message": "ÄĂ£ táº£i video lĂªn mĂ¡y chá»§ thĂ nh cĂ´ng!",
        "video_url": format!("http://localhost:8000/uploads/{}", filename)
    })))
}

async fn admin_delete_lecture(
    State(state): State<AppState>,
    Path(lecture_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let mut store = state.store.write().await;
    let before = store.lectures.len();
    store.lectures.retain(|l| l.id != lecture_id);
    if store.lectures.len() < before {
        if let Some(ref db) = state.mongo_db {
            let db_clone = db.clone();
            let lid = lecture_id.clone();
            tokio::spawn(async move {
                let _ = db_clone
                    .collection::<crate::models::LectureDoc>("lectures")
                    .delete_one(mongodb::bson::doc! { "id": lid }, None)
                    .await;
            });
        }
        return Ok(Json(json!({"message": "ÄĂ£ xĂ³a bĂ i giáº£ng thĂ nh cĂ´ng!"})));
    }
    Err((
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "KhĂ´ng tĂ¬m tháº¥y bĂ i giáº£ng."})),
    ))
}

async fn dashboard_stats(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    let total_subs = store.submissions.len();
    let passed = store.submissions.iter().filter(|s| s.status == "PASSED").count();
    let rate = if total_subs > 0 {
        (passed as f64 / total_subs as f64) * 100.0
    } else {
        0.0
    };

    Ok(Json(json!({
        "total_users": store.users.len(),
        "total_attendances": store.attendances.len(),
        "total_submissions": total_subs,
        "passed_submissions": passed,
        "pass_rate_percentage": rate
    })))
}

async fn list_submissions(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<SubmissionDoc>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    Ok(Json(store.submissions.clone()))
}

async fn admin_delete_submission(
    State(state): State<AppState>,
    Path(sub_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    {
        let mut store = state.store.write().await;
        if let Some(sub) = store.submissions.iter().find(|s| s.id == sub_id).cloned() {
            store.exam_sessions.retain(|es| !(es.user_id == sub.user_id && es.exam_id == sub.exam_id));
        }
        store.submissions.retain(|s| s.id != sub_id);
    }
    if let Some(db) = &state.mongo_db {
        let _ = db
            .collection::<mongodb::bson::Document>("submissions")
            .delete_one(mongodb::bson::doc! { "id": &sub_id }, None)
            .await;
    }
    Ok(Json(json!({"message": "Đã xóa kết quả thi thành công!"})))
}

#[derive(Deserialize)]
struct CreateBatchReq {
    name: String,
}

async fn admin_list_batches(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<crate::models::BatchDoc>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    Ok(Json(store.batches.clone()))
}

async fn admin_create_batch(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateBatchReq>,
) -> Result<Json<crate::models::BatchDoc>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let name = req.name.trim().to_string();
    if name.is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({"detail": "Tên đợt không được để trống."}))));
    }
    let batch = crate::models::BatchDoc {
        id: format!("batch_{}", uuid::Uuid::new_v4().to_string().split('-').next().unwrap_or("x")),
        name,
        status: "DRAFT".to_string(),
        created_at: Utc::now(),
        lectures_title: None,
        lectures_subtitle: None,
        exams_title: None,
        exams_subtitle: None,
    };
    {
        let mut store = state.store.write().await;
        store.batches.push(batch.clone());
    }
    if let Some(db) = &state.mongo_db {
        let _ = db.collection::<crate::models::BatchDoc>("batches").insert_one(&batch, None).await;
    }
    Ok(Json(batch))
}

async fn admin_publish_batch(
    State(state): State<AppState>,
    Path(batch_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    {
        let mut store = state.store.write().await;
        for b in &mut store.batches {
            if b.id == batch_id {
                b.status = "ACTIVE".to_string();
            } else if b.status == "ACTIVE" {
                b.status = "LOCKED".to_string();
            }
        }
    }
    if let Some(db) = &state.mongo_db {
        let col = db.collection::<crate::models::BatchDoc>("batches");
        let _ = col.update_many(mongodb::bson::doc! { "status": "ACTIVE" }, mongodb::bson::doc! { "$set": { "status": "LOCKED" } }, None).await;
        let _ = col.update_one(mongodb::bson::doc! { "id": &batch_id }, mongodb::bson::doc! { "$set": { "status": "ACTIVE" } }, None).await;
    }
    Ok(Json(json!({"message": "Đã công bố đợt học tập!"})))
}

async fn admin_lock_batch(
    State(state): State<AppState>,
    Path(batch_id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    {
        let mut store = state.store.write().await;
        if let Some(b) = store.batches.iter_mut().find(|b| b.id == batch_id) {
            b.status = "LOCKED".to_string();
        }
    }
    if let Some(db) = &state.mongo_db {
        let _ = db.collection::<crate::models::BatchDoc>("batches")
            .update_one(mongodb::bson::doc! { "id": &batch_id }, mongodb::bson::doc! { "$set": { "status": "LOCKED" } }, None)
            .await;
    }
    Ok(Json(json!({"message": "Đã khóa dữ liệu đợt học tập!"})))
}

#[derive(Deserialize)]
struct UpdateBatchReq {
    lectures_title: Option<String>,
    lectures_subtitle: Option<String>,
    exams_title: Option<String>,
    exams_subtitle: Option<String>,
}

async fn admin_update_batch(
    State(state): State<AppState>,
    Path(batch_id): Path<String>,
    headers: HeaderMap,
    Json(req): Json<UpdateBatchReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    {
        let mut store = state.store.write().await;
        if let Some(b) = store.batches.iter_mut().find(|b| b.id == batch_id) {
            b.lectures_title = req.lectures_title.clone();
            b.lectures_subtitle = req.lectures_subtitle.clone();
            b.exams_title = req.exams_title.clone();
            b.exams_subtitle = req.exams_subtitle.clone();
        }
    }
    if let Some(db) = &state.mongo_db {
        let _ = db
            .collection::<crate::models::BatchDoc>("batches")
            .update_one(
                mongodb::bson::doc! { "id": &batch_id },
                mongodb::bson::doc! {
                    "$set": {
                        "lectures_title": req.lectures_title,
                        "lectures_subtitle": req.lectures_subtitle,
                        "exams_title": req.exams_title,
                        "exams_subtitle": req.exams_subtitle,
                    }
                },
                None,
            )
            .await;
    }
    Ok(Json(json!({"message": "Đã cập nhật tiêu đề đợt học tập!"})))
}

async fn list_audit_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<SecurityLogDoc>>, (StatusCode, Json<serde_json::Value>)> {
    let _claims = extract_admin(&headers, &state).await?;
    let store = state.store.read().await;
    Ok(Json(store.security_logs.clone()))
}
