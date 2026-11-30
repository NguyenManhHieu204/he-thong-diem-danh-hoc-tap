from fastapi import APIRouter, Depends, Query, HTTPException, status
from typing import Dict, Any, Optional, List

from app.database import get_database
from app.security import get_current_user_payload
from app.audit import mask_phone

router = APIRouter(prefix="/api/admin", tags=["Thống kê Ban Tổ chức & Nhật ký An ninh"])

@router.get("/dashboard-stats")
async def get_dashboard_stats(user_payload: Dict[str, Any] = Depends(get_current_user_payload)):
    """Thống kê tổng quan tiến độ học tập và kiểm tra nghị quyết phục vụ Ban Tổ chức."""
    db = get_database()

    total_users = await db["users"].count_documents({})
    total_attendances = await db["attendances"].count_documents({})
    total_submissions = await db["submissions"].count_documents({})
    passed_submissions = await db["submissions"].count_documents({"status": "PASSED"})

    pass_rate = round((passed_submissions / total_submissions * 100), 1) if total_submissions > 0 else 0.0

    return {
        "total_users": total_users,
        "total_attendances": total_attendances,
        "total_submissions": total_submissions,
        "passed_submissions": passed_submissions,
        "pass_rate_percentage": pass_rate
    }

@router.get("/submissions")
async def list_submissions(
    branch_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """Danh sách kết quả kiểm tra theo Chi bộ (Chuẩn hóa dữ liệu theo Nghị định 13/2023/NĐ-CP)."""
    db = get_database()
    filter_q: Dict[str, Any] = {}
    if branch_id:
        filter_q["branch_id"] = branch_id
    if status:
        filter_q["status"] = status

    cursor = db["submissions"].find(filter_q)
    results = await cursor.to_list(length=500)

    formatted = []
    for s in results:
        formatted.append({
            "id": str(s["_id"]),
            "user_id": s.get("user_id"),
            "full_name": s.get("full_name"),
            "branch_name": s.get("branch_name"),
            "score": s.get("score"),
            "status": s.get("status"),
            "submit_time": s.get("submit_time"),
            "certificate_code": s.get("certificate_code")
        })

    return formatted

@router.get("/audit-logs")
async def get_audit_logs(
    severity: Optional[str] = Query(None, description="Lọc theo mức độ: INFO, WARN, CRITICAL"),
    event_type: Optional[str] = Query(None, description="Lọc theo loại sự kiện"),
    limit: int = Query(50, ge=1, le=200),
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """
    Nhật ký An toàn Thông tin (Security Audit Trail) theo chuẩn TCVN 11930 / ISO 27001.
    Giúp Ban Tổ chức giám sát các sự kiện an ninh, phát hiện gian lận và can thiệp trái phép.
    """
    db = get_database()
    filter_q: Dict[str, Any] = {}
    if severity:
        filter_q["severity"] = severity.upper()
    if event_type:
        filter_q["event_type"] = event_type

    cursor = db["security_logs"].find(filter_q)
    logs = await cursor.to_list(length=limit)

    formatted_logs = []
    for l in logs:
        formatted_logs.append({
            "id": str(l["_id"]),
            "timestamp": l.get("timestamp"),
            "event_type": l.get("event_type"),
            "severity": l.get("severity"),
            "user_id": l.get("user_id"),
            "phone_masked": l.get("phone_masked"),
            "ip_address": l.get("ip_address"),
            "user_agent": l.get("user_agent"),
            "details": l.get("details", {})
        })

    return formatted_logs
