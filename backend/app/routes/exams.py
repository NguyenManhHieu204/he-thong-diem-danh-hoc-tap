import json
import random
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, Request, Response, HTTPException, status, Header, Query

from app.database import get_database
from app.limiter import limiter
from app.config import settings
from app.models.exam import ExamClientResponse, QuestionClient
from app.models.submission import StartExamResponse, SubmitExamRequest, SubmissionResponse, CertificateData
from app.models.user import BRANCH_CHOICES
from app.security import get_current_user_payload, verify_hmac_integrity
from app.audit import record_security_audit, mask_phone

router = APIRouter(prefix="/api/exams", tags=["Kiểm tra Nhận thức & Nộp bài"])

REQUIRED_STUDY_SECONDS = 600 # Tối thiểu 10 phút (600 giây) học tập

def get_branch_name(branch_id: str) -> str:
    for b in BRANCH_CHOICES:
        if b["id"] == branch_id:
            return b["name"]
    return branch_id

@router.get("/active", response_model=ExamClientResponse)
async def get_active_exam(user_payload: Dict[str, Any] = Depends(get_current_user_payload)):
    """
    Lấy đề thi nhận thức đang kích hoạt.
    QUY TẮC BẢO MẬT BẮT BUỘC THEO SRS:
    TUYỆT ĐỐI KHÔNG gửi trường 'correct_answer' xuống Client!
    Đề thi được xáo trộn thứ tự các câu hỏi để chống nhìn bài.
    """
    db = get_database()
    exam = await db["exams"].find_one({"is_active": True})
    if not exam:
        raise HTTPException(status_code=404, detail="Hiện không có đợt kiểm tra nhận thức nào đang mở.")

    raw_questions = exam.get("questions", [])
    shuffled_questions = list(raw_questions)
    
    # Xáo trộn đề ngẫu nhiên theo ID người dùng
    seed_val = int(user_payload.get("sub", "0")[:4], 16) if ObjectId.is_valid(user_payload.get("sub")) else 42
    random.seed(seed_val)
    random.shuffle(shuffled_questions)

    client_questions = [
        QuestionClient(
            q_id=q["q_id"],
            content=q["content"],
            options=q["options"]
        )
        for q in shuffled_questions
    ]

    return ExamClientResponse(
        id=str(exam["_id"]),
        title=exam.get("title", "Kiểm tra nhận thức"),
        description=exam.get("description", "Bài kiểm tra nhận thức Nghị quyết"),
        questions=client_questions,
        duration_minutes=exam.get("duration_minutes", 15),
        total_questions=len(client_questions)
    )

@router.post("/{exam_id}/start", response_model=StartExamResponse)
async def start_exam(
    exam_id: str,
    request: Request,
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """
    Bắt đầu bài thi và kích hoạt ĐỒNG HỒ ĐẾM NGƯỢC TỪ BACKEND (Server-side Timer).
    Có chốt chặn an toàn kiểm tra thời gian học tập trên máy chủ.
    """
    db = get_database()
    user_id = user_payload.get("sub")

    # 1. KIỂM TRA CHỐNG LÀM LẶP (NẾU ĐÃ NỘP BÀI RỒI)
    existing_sub = await db["submissions"].find_one({
        "user_id": str(user_id),
        "exam_id": str(exam_id)
    })
    if existing_sub:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Đảng viên đã hoàn thành và nộp bài thi này trước đó!"
        )

    # 2. KIỂM TRA ĐIỀU KIỆN TIÊN QUYẾT: ĐÃ HỌC TỐI THIỂU 10 PHÚT TRÊN SERVER CHƯA?
    all_study = await db["study_progress"].find({"user_id": str(user_id)}).to_list(length=100)
    total_study_seconds = sum(l.get("watched_seconds", 0) for l in all_study)

    # Nếu trên Production, kiểm tra nghiêm ngặt 10 phút (600 giây)
    if settings.ENVIRONMENT.lower() == "production" and total_study_seconds < REQUIRED_STUDY_SECONDS:
        await record_security_audit(
            event_type="EXAM_START_BLOCKED_INSUFFICIENT_STUDY",
            severity="WARN",
            request=request,
            user_id=user_id,
            phone=user_payload.get("phone"),
            details={"total_study_seconds": total_study_seconds, "required": REQUIRED_STUDY_SECONDS}
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Chưa đủ điều kiện tham gia kiểm tra! Quy chế yêu cầu học tập tối thiểu 10 phút. Thời gian ghi nhận hiện tại: {total_study_seconds // 60} phút."
        )

    exam = await db["exams"].find_one({"_id": ObjectId(exam_id) if ObjectId.is_valid(exam_id) else exam_id})
    if not exam:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài thi.")

    duration_minutes = exam.get("duration_minutes", 15)
    now = datetime.now(timezone.utc)

    # Kiểm tra session thi hiện tại
    session = await db["exam_sessions"].find_one({
        "user_id": str(user_id),
        "exam_id": str(exam_id)
    })

    if not session:
        expire_time = now + timedelta(minutes=duration_minutes)
        new_session = {
            "user_id": str(user_id),
            "exam_id": str(exam_id),
            "start_time": now,
            "expire_time": expire_time,
            "duration_minutes": duration_minutes,
            "is_submitted": False
        }
        res = await db["exam_sessions"].insert_one(new_session)
        session_id = str(res.inserted_id)
        start_time = now

        await record_security_audit(
            event_type="EXAM_SESSION_STARTED",
            severity="INFO",
            request=request,
            user_id=user_id,
            phone=user_payload.get("phone"),
            details={"exam_id": exam_id, "session_id": session_id, "duration_minutes": duration_minutes}
        )
    else:
        session_id = str(session["_id"])
        start_time = session["start_time"]
        expire_time = session["expire_time"]

    duration_seconds = max(0, int((expire_time - now).total_seconds()))

    return StartExamResponse(
        exam_id=str(exam_id),
        session_id=session_id,
        start_time=start_time,
        expire_time=expire_time,
        duration_minutes=duration_minutes,
        duration_seconds=duration_seconds
    )

@router.post("/{exam_id}/submit", response_model=SubmissionResponse)
@limiter.limit(settings.SUBMIT_RATE_LIMIT)
async def submit_exam(
    exam_id: str,
    request: Request,
    response: Response,
    x_signature: Optional[str] = Header(None, alias="X-Signature"),
    x_timestamp: Optional[str] = Header(None, alias="X-Timestamp"),
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """
    NỘP BÀI THI - TỔNG HỢP CÁC LỚP BẢO MẬT CAO CẤP:
    1. Rate Limiting: 5 lượt nộp / 1 IP / phút (chống DDoS / spam)
    2. Chữ ký Toàn vẹn (HMAC-SHA256): Chống Hacker sửa đổi Payload câu trả lời
    3. Server-side Timer: Kiểm soát thời gian nộp bài từ máy chủ (+30s buffer)
    4. Compound Index Database: Chống nộp lặp (Double Submit)
    5. Chấm điểm 100% trên Backend từ Ngân hàng câu hỏi
    6. Cấp Giấy chứng nhận điện tử đính kèm QR Code định danh
    7. Ghi nhận Security Audit Log
    """
    raw_body = await request.body()
    user_id = user_payload.get("sub")
    client_ip = request.client.host if request.client else "unknown"

    # 1. KIỂM TRA CHỮ KÝ TOÀN VẸN (HMAC-SHA256)
    if not verify_hmac_integrity(raw_body, x_signature, x_timestamp):
        await record_security_audit(
            event_type="SECURITY_PAYLOAD_TAMPER_DETECTED",
            severity="CRITICAL",
            request=request,
            user_id=user_id,
            phone=user_payload.get("phone"),
            details={"exam_id": exam_id, "signature_received": x_signature, "timestamp": x_timestamp}
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Phát hiện dữ liệu bất thường! Chữ ký toàn vẹn (HMAC-SHA256) sai lệch hoặc phiên gửi bị can thiệp trái phép."
        )

    try:
        body_json = json.loads(raw_body.decode("utf-8"))
        answers: Dict[str, str] = body_json.get("answers", {})
    except Exception:
        raise HTTPException(status_code=400, detail="Dữ liệu nộp bài không đúng định dạng JSON.")

    db = get_database()

    # 2. KIỂM TRA CHỐNG NỘP LẶP
    existing_sub = await db["submissions"].find_one({
        "user_id": str(user_id),
        "exam_id": str(exam_id)
    })
    if existing_sub:
        await record_security_audit(
            event_type="EXAM_DOUBLE_SUBMIT_BLOCKED",
            severity="WARN",
            request=request,
            user_id=user_id,
            phone=user_payload.get("phone"),
            details={"exam_id": exam_id}
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Đảng viên đã hoàn thành và nộp bài thi này trước đó!"
        )

    # 3. KIỂM TRA SERVER-SIDE TIMER (ĐỒNG HỒ TỪ BACKEND)
    session = await db["exam_sessions"].find_one({
        "user_id": str(user_id),
        "exam_id": str(exam_id)
    })
    now = datetime.now(timezone.utc)

    if session:
        grace_expire = session["expire_time"] + timedelta(seconds=30)
        if now > grace_expire:
            await record_security_audit(
                event_type="EXAM_SUBMIT_REJECTED_TIME_EXPIRED",
                severity="WARN",
                request=request,
                user_id=user_id,
                phone=user_payload.get("phone"),
                details={"expire_time": str(session["expire_time"]), "submit_time": str(now)}
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Đã hết thời gian làm bài quy định! Hệ thống Backend đã tự động khóa nhận bài."
            )
        attendance_time = session.get("start_time", now)
    else:
        attendance_time = now

    # 4. CHẤM ĐIỂM DỰA TRÊN NGÂN HÀNG CÂU HỎI TRONG DATABASE
    exam = await db["exams"].find_one({"_id": ObjectId(exam_id) if ObjectId.is_valid(exam_id) else exam_id})
    if not exam:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài thi trong cơ sở dữ liệu.")

    questions = exam.get("questions", [])
    total_questions = len(questions)
    if total_questions == 0:
        raise HTTPException(status_code=400, detail="Đề thi chưa có câu hỏi.")

    correct_map = {str(q["q_id"]): q.get("correct_answer", "").strip().upper() for q in questions}

    correct_count = 0
    for q_id_str, user_ans in answers.items():
        if q_id_str in correct_map:
            if user_ans.strip().upper() == correct_map[q_id_str]:
                correct_count += 1

    score = int(round((correct_count / total_questions) * 100))
    passing_score = exam.get("passing_score", 80)
    status_str = "PASSED" if score >= passing_score else "FAILED"

    # 5. TẠO GIẤY CHỨNG NHẬN ĐIỆN TỬ VÀ MÃ ĐỊNH DANH QR
    cert_code = f"NQ2026-{exam_id[-4:]}-{user_id[-4:]}-{random.randint(1000, 9999)}"
    cert_hash = hashlib.sha256(f"{user_id}:{exam_id}:{score}:{cert_code}".encode()).hexdigest()[:16]

    verification_url = f"/api/exams/verify-certificate/{cert_code}?sig={cert_hash}"
    qr_payload = json.dumps({
        "code": cert_code,
        "name": user_payload.get("full_name"),
        "branch": get_branch_name(user_payload.get("branch_id", "")),
        "exam": exam.get("title"),
        "score": score,
        "status": status_str,
        "date": now.strftime("%d/%m/%Y"),
        "sig": cert_hash
    }, ensure_ascii=False)

    certificate_data = None
    if status_str == "PASSED":
        certificate_data = CertificateData(
            certificate_code=cert_code,
            recipient_name=user_payload.get("full_name"),
            branch_name=get_branch_name(user_payload.get("branch_id", "")),
            exam_title=exam.get("title"),
            score=score,
            status=status_str,
            issued_at=now,
            verification_url=verification_url,
            qr_payload=qr_payload
        )

    # 6. LƯU VÀO MONGODB SUBMISSIONS COLLECTION
    submission_doc = {
        "user_id": str(user_id),
        "exam_id": str(exam_id),
        "full_name": user_payload.get("full_name"),
        "branch_id": user_payload.get("branch_id"),
        "branch_name": get_branch_name(user_payload.get("branch_id", "")),
        "attendance_time": attendance_time,
        "submit_time": now,
        "answers": answers,
        "score": score,
        "ip_address": client_ip,
        "status": status_str,
        "correct_count": correct_count,
        "total_questions": total_questions,
        "certificate_code": cert_code if status_str == "PASSED" else None,
        "certificate_hash": cert_hash if status_str == "PASSED" else None,
        "certificate_data": certificate_data.dict() if certificate_data else None
    }

    insert_sub = await db["submissions"].insert_one(submission_doc)
    sub_id = str(insert_sub.inserted_id)

    if session:
        await db["exam_sessions"].update_one(
            {"_id": session["_id"]},
            {"$set": {"is_submitted": True, "submission_id": sub_id}}
        )

    # 7. GHI AUDIT LOG KẾT QUẢ NỘP BÀI
    await record_security_audit(
        event_type="EXAM_SUBMITTED_SUCCESS",
        severity="INFO",
        request=request,
        user_id=user_id,
        phone=user_payload.get("phone"),
        details={
            "exam_id": exam_id,
            "score": score,
            "status": status_str,
            "correct_count": correct_count,
            "certificate_code": cert_code if status_str == "PASSED" else None
        }
    )

    return SubmissionResponse(
        id=sub_id,
        user_id=str(user_id),
        exam_id=str(exam_id),
        full_name=user_payload.get("full_name"),
        branch_name=get_branch_name(user_payload.get("branch_id", "")),
        attendance_time=attendance_time,
        submit_time=now,
        score=score,
        status=status_str,
        correct_count=correct_count,
        total_questions=total_questions,
        answers_count=len(answers),
        ip_address=client_ip,
        certificate=certificate_data
    )

@router.get("/verify-certificate/{cert_code}")
async def public_verify_certificate(cert_code: str, sig: str = Query(...)):
    """
    CỔNG XÁC THỰC GIẤY CHỨNG NHẬN ĐIỆN TỬ CÔNG KHAI (Public Certificate Verification Portal):
    Cho phép Ban Tổ chức hoặc bất kỳ ai quét mã QR trên Giấy chứng nhận để xác thực
    tính toàn vẹn và tính xác thực (Chống làm giả Photoshop/in giả mạo).
    """
    db = get_database()
    sub = await db["submissions"].find_one({"certificate_code": cert_code})
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy Giấy chứng nhận này trên hệ thống cơ sở dữ liệu."
        )

    # Kiểm tra chữ ký mật mã
    user_id = sub.get("user_id")
    exam_id = sub.get("exam_id")
    score = sub.get("score")
    expected_hash = hashlib.sha256(f"{user_id}:{exam_id}:{score}:{cert_code}".encode()).hexdigest()[:16]

    if not sig or sig.lower() != expected_hash.lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chữ ký mật mã của Giấy chứng nhận không hợp lệ hoặc đã bị can thiệp làm giả!"
        )

    full_name = sub.get("full_name", "")
    # Mask họ tên theo Nghị định 13 nếu là tra cứu công khai (VD: Nguyễn Văn A***)
    name_parts = full_name.split()
    masked_name = full_name
    if len(name_parts) > 1:
        masked_name = f"{' '.join(name_parts[:-1])} {name_parts[-1][0]}***"

    return {
        "status": "VALID",
        "verification_result": "HỢP LỆ VÀ ĐÃ ĐƯỢC XÁC THỰC BỞI HỘI ĐỒNG KIỂM TRA",
        "certificate_code": cert_code,
        "recipient_name": full_name,
        "recipient_name_masked": masked_name,
        "branch_name": sub.get("branch_name"),
        "exam_title": sub.get("certificate_data", {}).get("exam_title", "Kiểm tra nhận thức Nghị quyết"),
        "score": score,
        "issued_at": sub.get("submit_time"),
        "hash_signature": sig
    }

@router.get("/{exam_id}/my-result")
async def get_my_submission_result(
    exam_id: str,
    user_payload: Dict[str, Any] = Depends(get_current_user_payload)
):
    """Lấy kết quả nộp bài và Giấy chứng nhận nếu đã hoàn thành."""
    db = get_database()
    user_id = user_payload.get("sub")
    sub = await db["submissions"].find_one({
        "user_id": str(user_id),
        "exam_id": str(exam_id)
    })
    if not sub:
        return {"has_submitted": False}

    return {
        "has_submitted": True,
        "submission": {
            "id": str(sub["_id"]),
            "user_id": sub.get("user_id"),
            "exam_id": sub.get("exam_id"),
            "full_name": sub.get("full_name"),
            "branch_name": sub.get("branch_name"),
            "attendance_time": sub.get("attendance_time"),
            "submit_time": sub.get("submit_time"),
            "score": sub.get("score"),
            "status": sub.get("status"),
            "correct_count": sub.get("correct_count"),
            "total_questions": sub.get("total_questions"),
            "answers_count": len(sub.get("answers", {})),
            "ip_address": sub.get("ip_address"),
            "certificate": sub.get("certificate_data")
        }
    }
