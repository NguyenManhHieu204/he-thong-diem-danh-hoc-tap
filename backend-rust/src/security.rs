use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Algorithm, Argon2, Params, Version,
};
use chrono::{Duration, Utc};
use hmac::{Hmac, Mac};
use jsonwebtoken::{decode, encode, Algorithm as JwtAlg, Header, Validation};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::config::Config;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,
    pub phone: String,
    pub full_name: String,
    pub branch_id: String,
    pub role: String,
    pub session_id: String,
    pub token_type: String,
    pub exp: usize,
    pub iat: usize,
}

/// Băm mật khẩu bằng Argon2id theo đúng chuẩn SRS 2026:
/// Time cost: 2, Memory cost: 65536 (64MB), Parallelism: 2
pub fn hash_password(password: &str) -> Result<String, String> {
    let params = Params::new(65536, 2, 2, Some(32)).map_err(|e| e.to_string())?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let salt = SaltString::generate(&mut OsRng);
    let hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| e.to_string())?;
    Ok(hash.to_string())
}

pub fn verify_password(plain: &str, hashed: &str) -> bool {
    let parsed = match PasswordHash::new(hashed) {
        Ok(p) => p,
        Err(_) => return false,
    };
    Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok()
}

pub fn create_token(
    config: &Config,
    user_id: &str,
    phone: &str,
    full_name: &str,
    branch_id: &str,
    role: &str,
    session_id: &str,
    token_type: &str,
) -> Result<String, String> {
    let now = Utc::now();
    let exp = if token_type == "access" {
        now + Duration::minutes(config.access_token_expire_minutes)
    } else {
        now + Duration::days(config.refresh_token_expire_days)
    };

    let claims = Claims {
        sub: user_id.to_string(),
        phone: phone.to_string(),
        full_name: full_name.to_string(),
        branch_id: branch_id.to_string(),
        role: role.to_string(),
        session_id: session_id.to_string(),
        token_type: token_type.to_string(),
        exp: exp.timestamp() as usize,
        iat: now.timestamp() as usize,
    };

    let header = Header::new(JwtAlg::EdDSA);
    encode(&header, &claims, &config.encoding_key).map_err(|e| e.to_string())
}

pub fn decode_token(config: &Config, token: &str, expected_type: &str) -> Result<Claims, String> {
    let validation = Validation::new(JwtAlg::EdDSA);
    let token_data = decode::<Claims>(token, &config.decoding_key, &validation)
        .map_err(|e| format!("Token không hợp lệ hoặc đã hết hạn: {}", e))?;

    if token_data.claims.token_type != expected_type {
        return Err(format!("Token không đúng loại yêu cầu (cần {})", expected_type));
    }
    Ok(token_data.claims)
}

/// Kiểm tra chữ ký toàn vẹn HMAC-SHA256 (Chống dịch ngược & can thiệp gói tin)
pub fn verify_hmac_integrity(secret: &str, raw_body: &[u8], signature: &str, timestamp_str: &str) -> bool {
    let ts: i64 = match timestamp_str.parse() {
        Ok(v) => v,
        Err(_) => return false,
    };

    let current_ts = Utc::now().timestamp();
    if (current_ts - ts).abs() > 300 {
        return false;
    }

    let mut mac = match HmacSha256::new_from_slice(secret.as_bytes()) {
        Ok(m) => m,
        Err(_) => return false,
    };

    let body_str = String::from_utf8_lossy(raw_body);
    let message = format!("{}:{}", timestamp_str, body_str);
    mac.update(message.as_bytes());
    let expected = hex::encode(mac.finalize().into_bytes());

    expected.to_lowercase().as_bytes().ct_eq(signature.to_lowercase().as_bytes()).into()
}

/// Che giấu số điện thoại cá nhân (PII Masking - Nghị định 13/2023/NĐ-CP)
pub fn mask_phone(phone: &str) -> String {
    if phone.len() < 7 {
        return "N/A".to_string();
    }
    format!("{}****{}", &phone[..3], &phone[phone.len() - 3..])
}
