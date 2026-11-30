from fastapi import APIRouter, Depends, Request, HTTPException
from datetime import datetime, timezone
from typing import Dict, Any
from bson import ObjectId

from app.database import get_database
from app.security import get_current_user_payload

router = APIRouter(prefix="/api/attendance", tags=["Điểm danh & Thống kê tham gia"])

@router.get("/status")
async def get_attendance_status(
    request: Request,
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """
    Lấy thông tin điểm danh của người dùng hiện tại trong phiên học tập.
    Trả về Timestamp, IP ghi nhận, User-Agent.
    """
    user_id = user_payload.get("sub")
    db = get_database()
    now = datetime.now(timezone.utc)
    date_str = now.strftime("%Y-%m-%d")

    record = await db["attendances"].find_one({
        "user_id": str(user_id),
        "date_str": date_str
    })

    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "unknown")

    if not record:
        # Nếu chưa có, tự động ghi nhận điểm danh
        record = {
            "user_id": str(user_id),
            "full_name": user_payload.get("full_name"),
            "branch_id": user_payload.get("branch_id"),
            "date_str": date_str,
            "first_login_at": now,
            "last_active_at": now,
            "ip_address": client_ip,
            "user_agent": user_agent,
            "status": "PRESENT"
        }
        await db["attendances"].insert_one(record)

    return {
        "status": "PRESENT",
        "first_login_at": record.get("first_login_at"),
        "last_active_at": record.get("last_active_at"),
        "ip_address": record.get("ip_address", client_ip),
        "user_agent": record.get("user_agent", user_agent),
        "user_id": str(user_id),
        "full_name": user_payload.get("full_name"),
        "branch_id": user_payload.get("branch_id")
    }
