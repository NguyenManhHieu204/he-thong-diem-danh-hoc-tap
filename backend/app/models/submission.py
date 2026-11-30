from pydantic import BaseModel, Field
from typing import Dict, Optional, Any
from datetime import datetime

class StartExamResponse(BaseModel):
    exam_id: str
    session_id: str
    start_time: datetime
    expire_time: datetime
    duration_minutes: int
    duration_seconds: int

class SubmitExamRequest(BaseModel):
    answers: Dict[str, str] = Field(..., description="Từ điển câu trả lời, key là q_id dạng string, value là đáp án (A, B, C, D)")

class CertificateData(BaseModel):
    certificate_code: str
    recipient_name: str
    branch_name: str
    exam_title: str
    score: int
    status: str
    issued_at: datetime
    verification_url: str
    qr_payload: str

class SubmissionResponse(BaseModel):
    id: str
    user_id: str
    exam_id: str
    full_name: str
    branch_name: str
    attendance_time: datetime
    submit_time: datetime
    score: int
    status: str # "PASSED" | "FAILED"
    correct_count: int
    total_questions: int
    answers_count: int
    ip_address: str
    certificate: Optional[CertificateData] = None
