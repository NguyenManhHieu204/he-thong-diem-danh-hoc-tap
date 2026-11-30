from pydantic import BaseModel, Field
from typing import List, Optional

class QuestionDB(BaseModel):
    q_id: int
    content: str
    options: List[str]
    correct_answer: str # Lưu trong DB để chấm điểm trên Server

class QuestionClient(BaseModel):
    q_id: int
    content: str
    options: List[str]
    # TUYỆT ĐỐI KHÔNG CHỨA correct_answer khi trả về Client

class ExamDB(BaseModel):
    id: Optional[str] = None
    title: str
    description: Optional[str] = None
    questions: List[QuestionDB]
    duration_minutes: int = 15
    passing_score: int = 80 # Mặc định 80% là Đạt (PASSED)
    is_active: bool = True

class ExamClientResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    questions: List[QuestionClient]
    duration_minutes: int
    total_questions: int
