from pydantic import BaseModel, Field, validator
from typing import Optional
from datetime import datetime
import re

BRANCH_CHOICES = [
    {"id": "CB_TINH_UY_01", "name": "Chi bộ Ban Tổ chức Tỉnh ủy"},
    {"id": "CB_TINH_UY_02", "name": "Chi bộ Ban Tuyên giáo Tỉnh ủy"},
    {"id": "CB_TINH_UY_03", "name": "Chi bộ Văn phòng Tỉnh ủy"},
    {"id": "CB_CO_QUAN_01", "name": "Chi bộ Sở Giáo dục & Đào tạo"},
    {"id": "CB_CO_QUAN_02", "name": "Chi bộ Sở Y tế"},
    {"id": "CB_CO_QUAN_03", "name": "Chi bộ Đoàn Thanh niên"},
    {"id": "CB_CO_QUAN_04", "name": "Chi bộ Khối Doanh nghiệp"},
    {"id": "CB_CO_QUAN_05", "name": "Chi bộ Quân sự / Công an"},
]

class PhoneCheckRequest(BaseModel):
    phone: str = Field(..., description="Số điện thoại của Đảng viên")

    @validator("phone")
    def validate_phone(cls, v):
        clean = re.sub(r"\s+", "", v)
        if not re.match(r"^0\d{9}$", clean):
            raise ValueError("Số điện thoại không hợp lệ (Phải gồm 10 chữ số và bắt đầu bằng số 0)")
        return clean

class PhoneCheckResponse(BaseModel):
    exists: bool
    phone: str
    full_name: Optional[str] = None
    branch_name: Optional[str] = None

class UserRegisterRequest(BaseModel):
    phone: str
    full_name: str = Field(..., min_length=2, max_length=100)
    branch_id: str
    password: str = Field(..., min_length=6, max_length=100)

    @validator("phone")
    def validate_phone(cls, v):
        clean = re.sub(r"\s+", "", v)
        if not re.match(r"^0\d{9}$", clean):
            raise ValueError("Số điện thoại không hợp lệ")
        return clean

class UserLoginRequest(BaseModel):
    phone: str
    password: str

    @validator("phone")
    def validate_phone(cls, v):
        return re.sub(r"\s+", "", v)

class UserResponse(BaseModel):
    id: str
    phone: str
    full_name: str
    branch_id: str
    branch_name: Optional[str] = None
    role: str
    created_at: datetime
