use std::env;
use ed25519_dalek::{SigningKey, pkcs8::EncodePrivateKey};
use jsonwebtoken::{EncodingKey, DecodingKey};
use sha2::{Digest, Sha256};

#[derive(Clone)]
pub struct Config {
    pub environment: String,
    pub port: u16,
    pub mongodb_uri: String,
    pub database_name: String,
    pub client_shared_secret: String,
    pub access_token_expire_minutes: i64,
    pub refresh_token_expire_days: i64,
    pub encoding_key: EncodingKey,
    pub decoding_key: DecodingKey,
}

impl Config {
    pub fn from_env() -> Self {
        let _ = dotenvy::dotenv();
        let environment = env::var("ENVIRONMENT").unwrap_or_else(|_| "development".to_string());
        let port = env::var("PORT")
            .unwrap_or_else(|_| "8000".to_string())
            .parse::<u16>()
            .unwrap_or(8000);
        let mongodb_uri = env::var("MONGODB_URI").unwrap_or_else(|_| "mongodb://localhost:27017".to_string());
        let database_name = env::var("DATABASE_NAME").unwrap_or_else(|_| "hoc_tap_nghi_quyet".to_string());
        let client_shared_secret = env::var("CLIENT_SHARED_SECRET")
            .unwrap_or_else(|_| "NghiQuyetTW2026_SecureHMAC_AntiTamper_Key99#".to_string());
        let access_token_expire_minutes = env::var("ACCESS_TOKEN_EXPIRE_MINUTES")
            .unwrap_or_else(|_| "15".to_string())
            .parse::<i64>()
            .unwrap_or(15);

        // Derive deterministic Ed25519 keypair from secret so restarts don't invalidate active JWTs
        let mut hasher = Sha256::new();
        hasher.update(client_shared_secret.as_bytes());
        let seed: [u8; 32] = hasher.finalize().into();
        let signing_key = SigningKey::from_bytes(&seed);
        let verifying_key = signing_key.verifying_key();

        let priv_der = signing_key
            .to_pkcs8_der()
            .expect("Failed to encode Ed25519 private key");

        let encoding_key = EncodingKey::from_ed_der(priv_der.as_bytes());
        let decoding_key = DecodingKey::from_ed_der(verifying_key.as_bytes());

        Self {
            environment,
            port,
            mongodb_uri,
            database_name,
            client_shared_secret,
            access_token_expire_minutes,
            refresh_token_expire_days: 7,
            encoding_key,
            decoding_key,
        }
    }
}

pub fn get_branches() -> Vec<(&'static str, &'static str)> {
    vec![
        ("CB_TH_01", "Chi bộ Cơ quan Đảng ủy - UBND xã Thuận Hạnh"),
        ("CB_TH_02", "Chi bộ Công an xã Thuận Hạnh"),
        ("CB_TH_03", "Chi bộ Quân sự xã Thuận Hạnh"),
        ("CB_TH_04", "Chi bộ Trường học xã Thuận Hạnh"),
        ("CB_TH_05", "Chi bộ Trạm Y tế xã Thuận Hạnh"),
        ("CB_TH_06", "Chi bộ Thôn 1 - xã Thuận Hạnh"),
        ("CB_TH_07", "Chi bộ Thôn 2 - xã Thuận Hạnh"),
        ("CB_TH_08", "Chi bộ Thôn 3 - xã Thuận Hạnh"),
    ]
}

pub fn get_branch_name(branch_id: &str) -> String {
    for (id, name) in get_branches() {
        if id == branch_id {
            return name.to_string();
        }
    }
    branch_id.to_string()
}
