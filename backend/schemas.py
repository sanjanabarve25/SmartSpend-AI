from datetime import date
from decimal import Decimal
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field

UserRole = Literal["employee", "manager", "finance"]
CurrencyCode = Literal["INR", "USD", "EUR", "GBP"]
ExpenseStatus = Literal[
    "Draft",
    "Submitted",
    "Pending Approval",
    "Approved",
    "Rejected",
    "Paid",
    "Correction Requested",
]


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    department: str = Field(default="Operations", max_length=120)
    role: UserRole = "employee"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: UserRole
    name: str
    organization_id: str


class LineItemSchema(BaseModel):
    description: str
    quantity: int = Field(ge=1)
    unit_price: Decimal = Field(ge=0)
    total: Decimal = Field(ge=0)


class ExpenseCreateRequest(BaseModel):
    idempotency_key: Optional[str] = Field(default=None, max_length=120)
    merchant: str = Field(min_length=1, max_length=180)
    expense_date: date
    total_amount: Decimal = Field(gt=0)
    tax_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    currency: CurrencyCode = "INR"
    category_name: str = Field(min_length=1, max_length=80)
    ai_suggested_category: Optional[str] = None
    description: str = ""
    line_items: List[LineItemSchema] = Field(default_factory=list)
    receipt_id: Optional[str] = None
    ai_extracted_original: Optional[dict] = None
    confidence_scores: Optional[Dict[str, float]] = None
    confirmed_uncertain_fields: List[str] = Field(default_factory=list)
    status: Literal["Draft", "Pending Approval"] = "Pending Approval"


class RejectExpenseRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class CorrectionRequest(BaseModel):
    note: str = Field(min_length=3, max_length=500)


class ResolveFlagRequest(BaseModel):
    resolution_note: str = Field(min_length=3, max_length=500)


class PolicyUpdateRequest(BaseModel):
    limit_amount_inr: Optional[Decimal] = Field(default=None, ge=0)
    enabled: Optional[bool] = None


class AssistantQueryRequest(BaseModel):
    query: str = Field(min_length=2, max_length=400)
    currency: CurrencyCode = "INR"
