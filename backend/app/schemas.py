from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=150)
    password: str = Field(..., min_length=4, max_length=128)


class MeasurementInput(BaseModel):
    parameter_name: str = Field(..., min_length=1, max_length=120)
    actual_value: Optional[float] = None


class InspectionCreateRequest(BaseModel):
    product_id: int
    batch_number: str = Field(..., min_length=1, max_length=80)
    inspection_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    inspector_name: str = Field(..., min_length=1, max_length=120)
    source_filename: str = "manual_entry"
    notes: str = ""
    measurements: List[MeasurementInput]


class ApprovalSubmitRequest(BaseModel):
    comment: str = ""


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVED|REJECTED)$")
    comment: str = Field(..., min_length=3, max_length=1000)
    confirm_failed_override: bool = False


class ChatMessage(BaseModel):
    role: str
    content: str


class AIChatRequest(BaseModel):
    inspection_id: int
    message: str = Field(..., min_length=1, max_length=2000)
    history: List[ChatMessage] = []
