from fastapi import APIRouter, Depends, Request, HTTPException, status
from datetime import datetime, timezone
from typing import Dict, Any, List
from pydantic import BaseModel, Field

from app.database import get_database
from app.security import get_current_user_payload
from app.audit import record_security_audit

router = APIRouter(prefix="/api/lectures", tags=["Tiến độ Học tập & Giám sát Server"])

REQUIRED_STUDY_SECONDS = 600 # Tối thiểu 10 phút (600 giây) học tập theo quy chế

class HeartbeatRequest(BaseModel):
    current_second: int = Field(..., ge=0, le=7200, description="Vị trí phát hiện tại của video (giây)")
    video_duration: int = Field(default=1500, ge=60, description="Tổng thời lượng bài giảng (giây)")

@router.post("/{lecture_id}/heartbeat")
async def record_study_heartbeat(
    lecture_id: str,
    req: HeartbeatRequest,
    request: Request,
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """
    Ghi nhận tiến độ học tập thực tế trên Máy chủ (Server-validated Study Time):
    Chống gian lận bằng cách can thiệp LocalStorage hoặc sửa code Frontend.
    Máy chủ kiểm tra tính hợp lệ của mốc thời gian theo dõi.
    """
    db = get_database()
    user_id = user_payload.get("sub")
    now = datetime.now(timezone.utc)

    # Lấy tiến độ trước đó của bài giảng này
    existing = await db["study_progress"].find_one({
        "user_id": str(user_id),
        "lecture_id": lecture_id
    })

    current_watched = req.current_second
    if existing:
        last_watched = existing.get("watched_seconds", 0)
        last_heartbeat = existing.get("last_heartbeat", now)
        
        # Kiểm tra nhảy vọt thời gian bất thường (Ví dụ 15 giây mà nhảy lên hơn 45 giây)
        time_elapsed = (now - last_heartbeat).total_seconds()
        diff = current_watched - last_watched
        if diff > max(45, time_elapsed + 15):
            # Phát hiện bất thường, chỉ tăng theo thời gian trôi qua thực tế
            current_watched = min(req.video_duration, last_watched + int(time_elapsed) + 2)
            await record_security_audit(
                event_type="STUDY_ANOMALY_DETECTED",
                severity="WARN",
                request=request,
                user_id=user_id,
                phone=user_payload.get("phone"),
                details={"lecture_id": lecture_id, "attempted_jump": diff, "adjusted_to": current_watched}
            )
        else:
            current_watched = max(last_watched, current_watched)

    is_completed = current_watched >= (req.video_duration * 0.85)

    await db["study_progress"].update_one(
        {"user_id": str(user_id), "lecture_id": lecture_id},
        {
            "$set": {
                "user_id": str(user_id),
                "lecture_id": lecture_id,
                "watched_seconds": current_watched,
                "video_duration": req.video_duration,
                "last_heartbeat": now,
                "is_completed": is_completed,
                "updated_at": now
            }
        },
        upsert=True
    )

    # Tính tổng thời gian học tập của Đảng viên trên toàn bộ các bài giảng
    all_lectures = await db["study_progress"].find({"user_id": str(user_id)}).to_list(length=100)
    total_watched_seconds = sum(l.get("watched_seconds", 0) for l in all_lectures)
    total_watched_minutes = total_watched_seconds // 60

    return {
        "status": "RECORDED",
        "lecture_id": lecture_id,
        "lecture_watched_seconds": current_watched,
        "is_completed": is_completed,
        "total_watched_seconds": total_watched_seconds,
        "total_watched_minutes": total_watched_minutes,
        "is_eligible_for_exam": total_watched_seconds >= REQUIRED_STUDY_SECONDS,
        "required_minutes": REQUIRED_STUDY_SECONDS // 60
    }

@router.get("/progress")
async def get_study_progress(user_payload: Dict[str, Any] = Depends(get_current_user_payload)):
    """Lấy tổng hợp tiến độ học tập của Đảng viên đã được máy chủ xác nhận."""
    db = get_database()
    user_id = user_payload.get("sub")

    all_lectures = await db["study_progress"].find({"user_id": str(user_id)}).to_list(length=100)
    
    total_watched_seconds = sum(l.get("watched_seconds", 0) for l in all_lectures)
    total_watched_minutes = total_watched_seconds // 60
    
    progress_map = {l["lecture_id"]: l.get("watched_seconds", 0) for l in all_lectures}
    completed_list = [l["lecture_id"] for l in all_lectures if l.get("is_completed", False)]

    return {
        "total_watched_seconds": total_watched_seconds,
        "total_watched_minutes": total_watched_minutes,
        "is_eligible_for_exam": total_watched_seconds >= REQUIRED_STUDY_SECONDS,
        "required_seconds": REQUIRED_STUDY_SECONDS,
        "required_minutes": REQUIRED_STUDY_SECONDS // 60,
        "progress_by_lecture": progress_map,
        "completed_lectures": completed_list
    }
