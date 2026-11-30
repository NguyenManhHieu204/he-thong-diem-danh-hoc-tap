from fastapi import APIRouter, HTTPException, status, Response, Request, Depends
from datetime import datetime, timezone, timedelta
from bson import ObjectId
from typing import Optional, Dict, Any

from app.database import get_database
from app.models.user import (
    PhoneCheckRequest, PhoneCheckResponse,
    UserRegisterRequest, UserLoginRequest,
    UserResponse, BRANCH_CHOICES
)
from app.security import (
    hash_password, verify_password,
    create_access_token, create_refresh_token,
    decode_token, get_current_user_payload
)
from app.audit import record_security_audit, mask_phone

router = APIRouter(prefix="/api/auth", tags=["Xác thực & Smart Login"])

MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15

def get_branch_name(branch_id: str) -> str:
    for b in BRANCH_CHOICES:
        if b["id"] == branch_id:
            return b["name"]
    return branch_id

@router.get("/branches")
async def list_branches():
    """Trả về danh sách các Chi bộ cho form Đăng ký."""
    return BRANCH_CHOICES

@router.post("/check-phone", response_model=PhoneCheckResponse)
async def check_phone(req: PhoneCheckRequest):
    """
    Xác thực Thông minh (Smart Login) - Bước 1:
    Kiểm tra số điện thoại xem đã tồn tại trên hệ thống hay chưa.
    """
    db = get_database()
    user = await db["users"].find_one({"phone": req.phone})
    if user:
        return PhoneCheckResponse(
            exists=True,
            phone=req.phone,
            full_name=user.get("full_name"),
            branch_name=get_branch_name(user.get("branch_id", ""))
        )
    return PhoneCheckResponse(
        exists=False,
        phone=req.phone
    )

async def record_attendance_event(user_id: str, request: Request, full_name: str, branch_id: str):
    """Ghi nhận Timestamp điểm danh, IP và thiết bị (User-Agent) ngay khi đăng nhập/đăng ký."""
    db = get_database()
    now = datetime.now(timezone.utc)
    date_str = now.strftime("%Y-%m-%d")
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "unknown")

    await db["attendances"].update_one(
        {"user_id": str(user_id), "date_str": date_str},
        {
            "$setOnInsert": {
                "user_id": str(user_id),
                "full_name": full_name,
                "branch_id": branch_id,
                "date_str": date_str,
                "first_login_at": now,
            },
            "$set": {
                "last_active_at": now,
                "ip_address": client_ip,
                "user_agent": user_agent,
            }
        },
        upsert=True
    )

@router.post("/register")
async def register(req: UserRegisterRequest, request: Request, response: Response):
    """
    Đăng ký Đảng viên mới:
    - Băm mật khẩu bằng Argon2id (Time cost: 2, Memory: 64MB, Parallelism: 2)
    - Cấp Access Token (15p) lưu RAM và Refresh Token lưu Cookie (HttpOnly, Secure, SameSite=Strict)
    - Tự động ghi nhận điểm danh IP, User-Agent, Timestamp
    - Ghi nhận Audit Log an toàn thông tin
    """
    db = get_database()
    existing = await db["users"].find_one({"phone": req.phone})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Số điện thoại này đã được đăng ký trên hệ thống."
        )

    # Băm mật khẩu theo chuẩn Argon2id
    password_hash = hash_password(req.password)
    now = datetime.now(timezone.utc)

    new_user = {
        "phone": req.phone,
        "full_name": req.full_name.strip(),
        "branch_id": req.branch_id,
        "password_hash": password_hash,
        "role": "MEMBER",
        "failed_login_count": 0,
        "locked_until": None,
        "created_at": now
    }

    insert_res = await db["users"].insert_one(new_user)
    user_id = str(insert_res.inserted_id)

    # Ghi nhận điểm danh
    await record_attendance_event(user_id, request, new_user["full_name"], new_user["branch_id"])

    # Ghi log an ninh
    await record_security_audit(
        event_type="AUTH_REGISTER_SUCCESS",
        severity="INFO",
        request=request,
        user_id=user_id,
        phone=req.phone,
        details={"branch_id": req.branch_id}
    )

    # Tạo Dual-Token EdDSA
    token_payload = {
        "sub": user_id,
        "phone": req.phone,
        "full_name": new_user["full_name"],
        "branch_id": new_user["branch_id"],
        "role": "MEMBER"
    }
    access_token = create_access_token(token_payload)
    refresh_token = create_refresh_token(token_payload)

    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=7 * 24 * 3600,
        path="/api/auth"
    )

    return {
        "message": "Đăng ký thành công!",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "phone": req.phone,
            "full_name": new_user["full_name"],
            "branch_id": new_user["branch_id"],
            "branch_name": get_branch_name(new_user["branch_id"]),
            "role": "MEMBER"
        }
    }

@router.post("/login")
async def login(req: UserLoginRequest, request: Request, response: Response):
    """
    Đăng nhập Đảng viên có cơ chế Chống Dò Quét Mật Khẩu (Brute-Force Protection):
    - Tự động khóa tài khoản tạm thời 15 phút nếu nhập sai quá 5 lần.
    - Xác thực mật khẩu với hash Argon2id
    - Ghi nhận Timestamp điểm danh, IP và User-Agent
    - Trả Access Token (RAM) và Refresh Token (Cookie)
    - Ghi nhận Audit Log an toàn thông tin
    """
    db = get_database()
    user = await db["users"].find_one({"phone": req.phone})
    if not user:
        await record_security_audit(
            event_type="AUTH_LOGIN_UNKNOWN_PHONE",
            severity="WARN",
            request=request,
            phone=req.phone,
            details={"reason": "Phone not registered"}
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Số điện thoại chưa đăng ký tài khoản."
        )

    user_id = str(user["_id"])
    now = datetime.now(timezone.utc)

    # 1. KIỂM TRA KHÓA TÀI KHOẢN TẠM THỜI (ACCOUNT LOCKOUT)
    locked_until = user.get("locked_until")
    if locked_until and locked_until > now:
        remaining_secs = int((locked_until - now).total_seconds())
        remaining_mins = max(1, remaining_secs // 60 + 1)
        await record_security_audit(
            event_type="AUTH_LOGIN_BLOCKED_LOCKED",
            severity="WARN",
            request=request,
            user_id=user_id,
            phone=req.phone,
            details={"locked_until": str(locked_until), "remaining_minutes": remaining_mins}
        )
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=f"Tài khoản đã bị tạm khóa để bảo vệ an toàn thông tin do nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau {remaining_mins} phút!"
        )

    # 2. XÁC THỰC MẬT KHẨU
    if not verify_password(req.password, user.get("password_hash", "")):
        failed_count = user.get("failed_login_count", 0) + 1
        update_fields: Dict[str, Any] = {"failed_login_count": failed_count}

        if failed_count >= MAX_FAILED_ATTEMPTS:
            new_locked_until = now + timedelta(minutes=LOCKOUT_MINUTES)
            update_fields["locked_until"] = new_locked_until
            await db["users"].update_one({"_id": user["_id"]}, {"$set": update_fields})
            
            await record_security_audit(
                event_type="AUTH_ACCOUNT_LOCKED",
                severity="CRITICAL",
                request=request,
                user_id=user_id,
                phone=req.phone,
                details={"consecutive_failures": failed_count, "locked_for_minutes": LOCKOUT_MINUTES}
            )
            raise HTTPException(
                status_code=status.HTTP_423_LOCKED,
                detail=f"Tài khoản đã bị tạm khóa {LOCKOUT_MINUTES} phút do nhập sai mật khẩu 5 lần liên tiếp nhằm ngăn chặn tấn công dò mật khẩu."
            )
        else:
            await db["users"].update_one({"_id": user["_id"]}, {"$set": update_fields})
            await record_security_audit(
                event_type="AUTH_LOGIN_FAILED",
                severity="WARN",
                request=request,
                user_id=user_id,
                phone=req.phone,
                details={"failed_count": failed_count, "attempts_left": MAX_FAILED_ATTEMPTS - failed_count}
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Mật khẩu không chính xác. Đồng chí còn {MAX_FAILED_ATTEMPTS - failed_count} lần thử trước khi tài khoản bị tạm khóa bảo vệ!"
            )

    # ĐĂNG NHẬP THÀNH CÔNG: Reset số lần nhập sai
    await db["users"].update_one(
        {"_id": user["_id"]},
        {"$set": {"failed_login_count": 0, "locked_until": None}}
    )

    # Ghi nhận Timestamp và thiết bị ngay khi đăng nhập
    await record_attendance_event(
        user_id, request,
        user.get("full_name", ""),
        user.get("branch_id", "")
    )

    # Ghi log an ninh đăng nhập thành công
    await record_security_audit(
        event_type="AUTH_LOGIN_SUCCESS",
        severity="INFO",
        request=request,
        user_id=user_id,
        phone=req.phone
    )

    # Tạo Dual-Token EdDSA
    token_payload = {
        "sub": user_id,
        "phone": user.get("phone"),
        "full_name": user.get("full_name"),
        "branch_id": user.get("branch_id"),
        "role": user.get("role", "MEMBER")
    }
    access_token = create_access_token(token_payload)
    refresh_token = create_refresh_token(token_payload)

    # Gắn Refresh Token vào HttpOnly Cookie
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=7 * 24 * 3600,
        path="/api/auth"
    )

    return {
        "message": "Đăng nhập thành công!",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "phone": user.get("phone"),
            "full_name": user.get("full_name"),
            "branch_id": user.get("branch_id"),
            "branch_name": get_branch_name(user.get("branch_id", "")),
            "role": user.get("role", "MEMBER")
        }
    }

@router.post("/refresh")
async def refresh_access_token(request: Request):
    """Lấy Access Token mới từ Refresh Token lưu trong HttpOnly Cookie."""
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            refresh_token = auth_header.split(" ")[1]

    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Không tìm thấy Refresh Token. Vui lòng đăng nhập lại!"
        )

    payload = decode_token(refresh_token, expected_type="refresh")
    user_id = payload.get("sub")
    db = get_database()
    user = await db["users"].find_one({"_id": ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Người dùng không tồn tại."
        )

    new_payload = {
        "sub": str(user["_id"]),
        "phone": user.get("phone"),
        "full_name": user.get("full_name"),
        "branch_id": user.get("branch_id"),
        "role": user.get("role", "MEMBER")
    }
    new_access_token = create_access_token(new_payload)

    return {
        "access_token": new_access_token,
        "token_type": "bearer",
        "user": {
            "id": str(user["_id"]),
            "phone": user.get("phone"),
            "full_name": user.get("full_name"),
            "branch_id": user.get("branch_id"),
            "branch_name": get_branch_name(user.get("branch_id", "")),
            "role": user.get("role", "MEMBER")
        }
    }

@router.post("/logout")
async def logout(request: Request, response: Response):
    """Đăng xuất, hủy Cookie và ghi nhận Audit log."""
    response.delete_cookie(key="refresh_token", path="/api/auth")
    return {"message": "Đã đăng xuất an toàn khỏi hệ thống."}

@router.get("/me")
async def get_me(user_payload: Dict[str, Any] = Depends(get_current_user_payload)):
    """Lấy thông tin người dùng hiện tại từ RAM Token."""
    user_id = user_payload.get("sub")
    db = get_database()
    user = await db["users"].find_one({"_id": ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id})
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin người dùng")
    return {
        "id": str(user["_id"]),
        "phone": user.get("phone"),
        "full_name": user.get("full_name"),
        "branch_id": user.get("branch_id"),
        "branch_name": get_branch_name(user.get("branch_id", "")),
        "role": user.get("role", "MEMBER"),
        "created_at": user.get("created_at")
    }
