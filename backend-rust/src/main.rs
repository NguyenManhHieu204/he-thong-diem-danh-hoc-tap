mod config;
mod models;
mod security;
mod state;
mod routes;

use axum::{
    extract::DefaultBodyLimit,
    http::{HeaderValue, Method},
    routing::get,
    Json, Router,
};
use serde_json::json;
use std::net::SocketAddr;
use tower_http::cors::{AllowHeaders, AllowOrigin, CorsLayer};
use tower_http::set_header::SetResponseHeaderLayer;
use tracing_subscriber;

use crate::config::Config;
use crate::state::AppState;

async fn health_check(axum::extract::State(state): axum::extract::State<AppState>) -> Json<serde_json::Value> {
    Json(json!({
        "status": "HEALTHY",
        "system": "Hệ thống Điểm danh & Học tập Nghị quyết (Rust Axum Engine)",
        "environment": state.config.environment,
        "security_standard": "TCVN 11930 / ISO 27001 / OWASP Top 10:2026",
        "mode": "100% Async - Tokio + Axum Native Binary"
    }))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    let config = Config::from_env();
    let port = config.port;
    let state = AppState::new(config).await;

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::mirror_request())
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(AllowHeaders::mirror_request())
        .allow_credentials(true);

    let _ = std::fs::create_dir_all("uploads");

    let app = Router::new()
        .route("/api/health", get(health_check))
        .nest_service("/uploads", tower_http::services::ServeDir::new("uploads"))
        .merge(routes::auth_routes())
        .merge(routes::attendance_routes())
        .merge(routes::lecture_routes())
        .merge(routes::exam_routes())
        .merge(routes::admin_routes())
        // Giới hạn Payload tối đa 2MB chống DoS
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        // OWASP Top 10:2026 Security Headers
        .layer(SetResponseHeaderLayer::overriding(
            axum::http::header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            axum::http::header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            axum::http::header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        ))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("🚀 Rust Axum Backend đang chạy tại http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .unwrap();
}
