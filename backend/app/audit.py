import logging
import re
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from fastapi import Request
from app.database import get_database

logger = logging.getLogger("security.audit")

def mask_phone(phone: Optional[str]) -> str:
    """
    Che giấu số điện thoại cá nhân (PII Masking) theo Nghị định 13/2023/NĐ-CP
    Ví dụ: 0912345678 -> 091****678
    """
    if not phone or len(phone) < 7:
        return "N/A"
    return f"{phone[:3]}****{phone[-3:]}"

async def record_security_audit(
    event_type: str,
    severity: str,
    request: Request,
    user_id: Optional[str] = None,
    phone: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None
):
    """
    Ghi nhận Nhật ký An toàn thông tin (Security Audit Trail) theo chuẩn TCVN 11930 / ISO 27001.
    Tự động ghi nhận IP, Thiết bị, Mức độ cảnh báo (INFO, WARN, CRITICAL).
    """
    db = get_database()
    now = datetime.now(timezone.utc)
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "unknown")

    log_entry = {
        "timestamp": now,
        "event_type": event_type,
        "severity": severity.upper(), # INFO, WARN, CRITICAL
        "user_id": str(user_id) if user_id else None,
        "phone_masked": mask_phone(phone),
        "ip_address": client_ip,
        "user_agent": user_agent,
        "details": details or {}
    }

    try:
        await db["security_logs"].insert_one(log_entry)
        log_msg = f"[AUDIT - {severity.upper()}] {event_type} | User: {mask_phone(phone)} | IP: {client_ip} | Info: {details}"
        if severity.upper() == "CRITICAL":
            logger.critical(log_msg)
        elif severity.upper() == "WARN":
            logger.warning(log_msg)
        else:
            logger.info(log_msg)
    except Exception as e:
        logger.error(f"Lỗi ghi log an ninh: {e}")
