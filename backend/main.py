import csv
import hashlib
import io
import uuid
from decimal import Decimal
from typing import List

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ai_service import answer_grounded_expense_query, validate_confidence_review
from auth import (
    create_access_token,
    get_current_user_claims,
    hash_password,
    require_roles,
    verify_password,
)
from database import AuditLogORM, ExpenseORM, PolicyRuleORM, UserORM, get_db
from policy_engine import convert_to_inr, evaluate_expense_policies
from schemas import (
    AssistantQueryRequest,
    CorrectionRequest,
    ExpenseCreateRequest,
    LoginRequest,
    PolicyUpdateRequest,
    RegisterRequest,
    RejectExpenseRequest,
    ResolveFlagRequest,
    TokenResponse,
)

app = FastAPI(title="SmartSpend AI API", version="1.0.0")

ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "application/pdf"}
MAX_RECEIPT_BYTES = 10 * 1024 * 1024  # 10 MB


@app.post("/api/v1/auth/register", response_model=TokenResponse, status_code=201)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(UserORM).where(UserORM.email == payload.email.lower()))
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered.")

    default_org_id = uuid.UUID("11111111-1111-1111-1111-111111111111")
    user = UserORM(
        organization_id=default_org_id,
        name=payload.name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        department=payload.department,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(
        {"sub": str(user.id), "org_id": str(user.organization_id), "role": user.role}
    )
    return TokenResponse(
        access_token=token,
        role=user.role,  # type: ignore[arg-type]
        name=user.name,
        organization_id=str(user.organization_id),
    )


@app.post("/api/v1/auth/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(UserORM).where(UserORM.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(
        {"sub": str(user.id), "org_id": str(user.organization_id), "role": user.role}
    )
    return TokenResponse(
        access_token=token,
        role=user.role,  # type: ignore[arg-type]
        name=user.name,
        organization_id=str(user.organization_id),
    )


@app.post("/api/v1/receipts/extract")
async def upload_and_extract_receipt(
    file: UploadFile = File(...),
    claims: dict = Depends(get_current_user_claims),
):
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload JPG, JPEG, PNG, or PDF.",
        )
    content = await file.read()
    if len(content) == 0 or len(content) > MAX_RECEIPT_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Receipt file must be between 1 byte and 10 MB.",
        )

    checksum = hashlib.sha256(content).hexdigest()
    return {
        "receipt_id": str(uuid.uuid4()),
        "file_name": file.filename,
        "checksum": checksum,
        "extracted": {
            "merchant": "Extracted Merchant",
            "expense_date": "2026-12-08",
            "total_amount": 850.00,
            "tax_amount": 40.00,
            "currency": "INR",
            "category_name": "Food",
        },
        "confidence": {
            "merchant": 96.0,
            "expense_date": 95.0,
            "total_amount": 98.0,
            "tax_amount": 92.0,
        },
    }


@app.post("/api/v1/expenses", status_code=201)
async def create_expense(
    payload: ExpenseCreateRequest,
    claims: dict = Depends(get_current_user_claims),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    emp_id = uuid.UUID(claims["sub"])

    # Idempotent retry-safe guard
    if payload.idempotency_key:
        existing = await db.scalar(
            select(ExpenseORM).where(
                ExpenseORM.organization_id == org_id,
                ExpenseORM.employee_id == emp_id,
                ExpenseORM.idempotency_key == payload.idempotency_key,
            )
        )
        if existing:
            return {"id": str(existing.id), "claim_code": existing.claim_code, "idempotent_replay": True}

    unconfirmed = validate_confidence_review(
        payload.confidence_scores,
        payload.confirmed_uncertain_fields,
        payload.status,
    )
    if unconfirmed:
        raise HTTPException(
            status_code=422,
            detail=f"Manual verification required for low-confidence fields (<85%): {', '.join(unconfirmed)}",
        )

    amount_inr = convert_to_inr(payload.total_amount, payload.currency)
    org_expenses_rows = (
        await db.scalars(select(ExpenseORM).where(ExpenseORM.organization_id == org_id))
    ).all()
    org_rules_rows = (
        await db.scalars(select(PolicyRuleORM).where(PolicyRuleORM.organization_id == org_id))
    ).all()

    flags = evaluate_expense_policies(
        merchant=payload.merchant,
        expense_date=payload.expense_date,
        amount_in_inr=amount_inr,
        category_name=payload.category_name,
        has_receipt=bool(payload.receipt_id),
        existing_expenses=[
            {
                "id": e.id,
                "claim_code": e.claim_code,
                "merchant": e.merchant,
                "expense_date": e.expense_date,
                "amount_in_inr": e.amount_in_inr,
                "category_name": e.category_name,
            }
            for e in org_expenses_rows
        ],
        rules=[
            {
                "category_name": r.category_name,
                "name": r.name,
                "limit_amount_inr": r.limit_amount_inr,
                "enabled": r.enabled,
            }
            for r in org_rules_rows
        ],
    )

    claim_code = f"EXP-2026-{str(uuid.uuid4())[:6].upper()}"
    expense = ExpenseORM(
        claim_code=claim_code,
        idempotency_key=payload.idempotency_key,
        organization_id=org_id,
        employee_id=emp_id,
        receipt_id=uuid.UUID(payload.receipt_id) if payload.receipt_id else None,
        merchant=payload.merchant.strip(),
        expense_date=payload.expense_date,
        total_amount=payload.total_amount,
        tax_amount=payload.tax_amount,
        currency=payload.currency,
        amount_in_inr=amount_inr,
        category_name=payload.category_name,
        ai_suggested_category=payload.ai_suggested_category or payload.category_name,
        description=payload.description,
        line_items=[li.model_dump(mode="json") for li in payload.line_items],
        ai_extracted_original=payload.ai_extracted_original,
        confidence_scores=payload.confidence_scores,
        status=payload.status,
    )
    db.add(expense)
    db.add(
        AuditLogORM(
            organization_id=org_id,
            actor_id=emp_id,
            action="EXPENSE_SUBMITTED" if payload.status != "Draft" else "EXPENSE_DRAFT_SAVED",
            target_id=claim_code,
            target_label=f"{payload.merchant} (₹{amount_inr:,.2f})",
            details=f"Created with {len(flags)} policy/anomaly flag(s).",
        )
    )
    await db.commit()
    await db.refresh(expense)
    return {"id": str(expense.id), "claim_code": expense.claim_code, "flags": flags}


@app.get("/api/v1/expenses")
async def list_expenses(
    claims: dict = Depends(get_current_user_claims),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    stmt = select(ExpenseORM).where(ExpenseORM.organization_id == org_id)
    if claims["role"] == "employee":
        stmt = stmt.where(ExpenseORM.employee_id == uuid.UUID(claims["sub"]))
    rows = (await db.scalars(stmt.order_by(ExpenseORM.expense_date.desc()))).all()
    return rows


@app.post("/api/v1/expenses/{expense_id}/approve")
async def approve_expense(
    expense_id: str,
    claims: dict = Depends(require_roles(["manager", "finance"])),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    exp = await db.scalar(
        select(ExpenseORM).where(
            ExpenseORM.id == uuid.UUID(expense_id),
            ExpenseORM.organization_id == org_id,
        )
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Expense claim not found.")
    exp.status = "Approved"
    db.add(
        AuditLogORM(
            organization_id=org_id,
            actor_id=uuid.UUID(claims["sub"]),
            action="EXPENSE_APPROVED",
            target_id=exp.claim_code,
            target_label=exp.merchant,
            details="Approved via manager/finance workflow.",
        )
    )
    await db.commit()
    return {"status": "Approved", "claim_code": exp.claim_code}


@app.post("/api/v1/expenses/{expense_id}/reject")
async def reject_expense(
    expense_id: str,
    payload: RejectExpenseRequest,
    claims: dict = Depends(require_roles(["manager", "finance"])),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    exp = await db.scalar(
        select(ExpenseORM).where(
            ExpenseORM.id == uuid.UUID(expense_id),
            ExpenseORM.organization_id == org_id,
        )
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Expense claim not found.")
    exp.status = "Rejected"
    exp.rejection_reason = payload.reason.strip()
    db.add(
        AuditLogORM(
            organization_id=org_id,
            actor_id=uuid.UUID(claims["sub"]),
            action="EXPENSE_REJECTED",
            target_id=exp.claim_code,
            target_label=exp.merchant,
            details=f"Rejected: {payload.reason.strip()}",
        )
    )
    await db.commit()
    return {"status": "Rejected", "reason": exp.rejection_reason}


@app.post("/api/v1/expenses/{expense_id}/request-correction")
async def request_correction(
    expense_id: str,
    payload: CorrectionRequest,
    claims: dict = Depends(require_roles(["manager", "finance"])),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    exp = await db.scalar(
        select(ExpenseORM).where(
            ExpenseORM.id == uuid.UUID(expense_id),
            ExpenseORM.organization_id == org_id,
        )
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Expense claim not found.")
    exp.status = "Correction Requested"
    exp.correction_note = payload.note.strip()
    db.add(
        AuditLogORM(
            organization_id=org_id,
            actor_id=uuid.UUID(claims["sub"]),
            action="CORRECTION_REQUESTED",
            target_id=exp.claim_code,
            target_label=exp.merchant,
            details=f"Correction note: {payload.note.strip()}",
        )
    )
    await db.commit()
    return {"status": "Correction Requested", "note": exp.correction_note}


@app.patch("/api/v1/policies/{rule_id}")
async def update_policy(
    rule_id: str,
    payload: PolicyUpdateRequest,
    claims: dict = Depends(require_roles(["finance"])),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    rule = await db.scalar(
        select(PolicyRuleORM).where(
            PolicyRuleORM.id == uuid.UUID(rule_id),
            PolicyRuleORM.organization_id == org_id,
        )
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Policy rule not found.")
    if payload.limit_amount_inr is not None:
        rule.limit_amount_inr = payload.limit_amount_inr
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    db.add(
        AuditLogORM(
            organization_id=org_id,
            actor_id=uuid.UUID(claims["sub"]),
            action="POLICY_RULE_UPDATED",
            target_id=str(rule.id),
            target_label=rule.name,
            details=f"Updated limit to ₹{rule.limit_amount_inr} (enabled={rule.enabled}).",
        )
    )
    await db.commit()
    return rule


@app.get("/api/v1/audit-logs")
async def get_audit_logs(
    claims: dict = Depends(require_roles(["finance"])),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    rows = (
        await db.scalars(
            select(AuditLogORM)
            .where(AuditLogORM.organization_id == org_id)
            .order_by(AuditLogORM.created_at.desc())
        )
    ).all()
    return rows


@app.post("/api/v1/assistant/query")
async def query_assistant(
    payload: AssistantQueryRequest,
    claims: dict = Depends(get_current_user_claims),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    stmt = select(ExpenseORM).where(ExpenseORM.organization_id == org_id)
    if claims["role"] == "employee":
        stmt = stmt.where(ExpenseORM.employee_id == uuid.UUID(claims["sub"]))
    rows = (await db.scalars(stmt)).all()
    serialized = [
        {
            "id": str(r.id),
            "claim_code": r.claim_code,
            "merchant": r.merchant,
            "expense_date": str(r.expense_date),
            "amount_in_inr": float(r.amount_in_inr),
            "category_name": r.category_name,
            "status": r.status,
            "flags": [],
        }
        for r in rows
    ]
    return answer_grounded_expense_query(payload.query, serialized, claims["role"])


@app.get("/api/v1/reports/export.csv")
async def export_csv(
    claims: dict = Depends(get_current_user_claims),
    db: AsyncSession = Depends(get_db),
):
    org_id = uuid.UUID(claims["org_id"])
    stmt = select(ExpenseORM).where(ExpenseORM.organization_id == org_id)
    if claims["role"] == "employee":
        stmt = stmt.where(ExpenseORM.employee_id == uuid.UUID(claims["sub"]))
    rows = (await db.scalars(stmt.order_by(ExpenseORM.expense_date.desc()))).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Claim Code", "Date", "Merchant", "Category", "Currency", "Total", "INR", "Status"])
    for r in rows:
        writer.writerow([
            r.claim_code,
            str(r.expense_date),
            r.merchant,
            r.category_name,
            r.currency,
            f"{r.total_amount:.2f}",
            f"{r.amount_in_inr:.2f}",
            r.status,
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=smartspend-expenses.csv"},
    )
