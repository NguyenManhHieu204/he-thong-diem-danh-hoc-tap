import time
import hmac
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
import jwt
from cryptography.hazmat.primitives import serialization
from fastapi import HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.config import settings

# -------------------------------------------------------------
# 1. BĂM MẬT KHẨU BẰNG ARGON2ID (CHUẨN SRS 2026)
# Time cost: 2, Memory cost: 65536 (64MB), Parallelism: 2
# -------------------------------------------------------------
argon2_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=2,
    hash_len=32,
    salt_len=16
)

def hash_password(password: str) -> str:
    """Băm mật khẩu sử dụng thuật toán Argon2id theo đúng chuẩn SRS."""
    return argon2_hasher.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Xác thực mật khẩu với chuỗi hash Argon2id."""
    try:
        return argon2_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False

# -------------------------------------------------------------
# 2. XÁC THỰC PHIÊN DUAL-TOKEN BẰNG THUẬT TOÁN EdDSA (Ed25519)
# -------------------------------------------------------------
# Load Ed25519 keys
private_key = serialization.load_pem_private_key(
    settings.EDDSA_PRIVATE_KEY_PEM.encode(),
    password=None
)
public_key = serialization.load_pem_public_key(
    settings.EDDSA_PUBLIC_KEY_PEM.encode()
)

def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Tạo Access Token tuổi thọ 15 phút, ký bằng EdDSA."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        
    to_encode.update({
        "exp": expire,
        "iat": now,
        "token_type": "access"
    })
    return jwt.encode(to_encode, private_key, algorithm="EdDSA")

def create_refresh_token(data: Dict[str, Any]) -> str:
    """Tạo Refresh Token tuổi thọ 7 ngày, ký bằng EdDSA để lưu trong HttpOnly Cookie."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({
        "exp": expire,
        "iat": now,
        "token_type": "refresh"
    })
    return jwt.encode(to_encode, private_key, algorithm="EdDSA")

def decode_token(token: str, expected_type: str = "access") -> Dict[str, Any]:
    """Giải mã và kiểm tra tính hợp lệ của token ký bằng EdDSA."""
    try:
        payload = jwt.decode(token, public_key, algorithms=["EdDSA"])
        if payload.get("token_type") != expected_type:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Token không đúng loại yêu cầu (cần {expected_type})"
            )
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên làm việc đã hết hạn. Vui lòng làm mới phiên!"
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã bị giả mạo!"
        )

# Bearer Token Dependency for Protected Routes
security_bearer = HTTPBearer(auto_error=False)

async def get_current_user_payload(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer)
) -> Dict[str, Any]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Yêu cầu đăng nhập để truy cập tài nguyên này."
        )
    return decode_token(credentials.credentials, expected_type="access")

# -------------------------------------------------------------
# 3. CHỮ KÝ TOÀN VẸN (HMAC-SHA256) CHỐNG DỊCH NGƯỢC & CAN THIỆP GÓI TIN
# -------------------------------------------------------------
def verify_hmac_integrity(raw_body: bytes, signature: Optional[str], timestamp_str: Optional[str]) -> bool:
    """
    Kiểm tra tính toàn vẹn của payload bài thi:
    Chữ ký = HMAC-SHA256(Secret_Key, f"{timestamp}:{raw_body}")
    Chống hacker sửa đổi dữ liệu (ví dụ đổi điểm từ 50 thành 100 qua Postman)
    và chống tấn công phát lại (Replay Attack) với độ lệch timestamp <= 300 giây.
    """
    if not signature or not timestamp_str:
        return False
        
    try:
        ts = int(timestamp_str)
    except ValueError:
        return False
        
    # Cho phép lệch tối đa 300 giây (5 phút) để bù độ trễ mạng và chênh lệch đồng hồ client/server
    current_ts = int(time.time())
    if abs(current_ts - ts) > 300:
        return False
        
    # Tính toán chữ ký HMAC kỳ vọng
    message = f"{timestamp_str}:{raw_body.decode('utf-8', errors='ignore')}".encode('utf-8')
    expected_sig = hmac.new(
        settings.CLIENT_SHARED_SECRET.encode('utf-8'),
        message,
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(expected_sig.lower(), signature.lower())
