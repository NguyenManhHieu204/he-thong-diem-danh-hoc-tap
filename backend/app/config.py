import os
from pydantic_settings import BaseSettings
from typing import List
from cryptography.hazmat.primitives.asymmetric import ed25519
from cryptography.hazmat.primitives import serialization

# Generate a default persistent-in-process Ed25519 keypair for dev fallback
_dev_priv_key = ed25519.Ed25519PrivateKey.generate()
_dev_priv_pem = _dev_priv_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption()
).decode()
_dev_pub_pem = _dev_priv_key.public_key().public_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PublicFormat.SubjectPublicKeyInfo
).decode()

class Settings(BaseSettings):
    PROJECT_NAME: str = "Hệ thống Điểm danh & Học tập Nghị quyết"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development") # "development" | "production"
    
    # MongoDB Atlas settings (M0 Free Tier)
    MONGODB_URI: str = os.getenv(
        "MONGODB_URI", 
        "mongodb://localhost:27017" # Atlas URI e.g. mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority
    )
    DATABASE_NAME: str = os.getenv("DATABASE_NAME", "hoc_tap_nghi_quyet")
    MAX_POOL_SIZE: int = int(os.getenv("MAX_POOL_SIZE", "100"))
    MIN_POOL_SIZE: int = int(os.getenv("MIN_POOL_SIZE", "10"))
    
    # Dual-Token EdDSA JWT settings
    EDDSA_PRIVATE_KEY_PEM: str = os.getenv("EDDSA_PRIVATE_KEY_PEM", _dev_priv_pem)
    EDDSA_PUBLIC_KEY_PEM: str = os.getenv("EDDSA_PUBLIC_KEY_PEM", _dev_pub_pem)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15  # 15 phút theo SRS
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7     # 7 ngày
    
    # Anti-tamper HMAC-SHA256 Shared Secret (Obfuscated on Frontend)
    CLIENT_SHARED_SECRET: str = os.getenv("CLIENT_SHARED_SECRET", "NghiQuyetTW2026_SecureHMAC_AntiTamper_Key99#")
    
    # Rate Limiting
    SUBMIT_RATE_LIMIT: str = "5/minute"
    
    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "https://*.pages.dev",
        "https://*.vercel.app"
    ]

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
