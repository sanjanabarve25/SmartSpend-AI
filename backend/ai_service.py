from decimal import Decimal
from typing import Dict, List


CONFIDENCE_THRESHOLD = 85.0


def validate_confidence_review(
    confidence_scores: Dict[str, float] | None,
    confirmed_fields: List[str],
    target_status: str,
) -> List[str]:
    """Returns unconfirmed fields below 85% confidence when submitting for approval."""
    if target_status == "Draft" or not confidence_scores:
        return []
    confirmed_set = set(confirmed_fields)
    return [
        field
        for field, score in confidence_scores.items()
        if float(score) < CONFIDENCE_THRESHOLD and field not in confirmed_set
    ]


def answer_grounded_expense_query(
    query: str,
    authorized_expenses: List[dict],
    role: str,
) -> dict:
    """Computes answers strictly from authorized records and returns supporting rows."""
    q = query.strip().lower()
    scope_label = "your personal" if role == "employee" else "organization-wide"

    if not authorized_expenses:
        return {
            "answer": f"No expense records exist in {scope_label} scope.",
            "data_period": "No data available",
            "supporting_expenses": [],
        }

    dates = sorted(str(e["expense_date"]) for e in authorized_expenses)
    full_period = f"{dates[0]} to {dates[-1]}"

    if "pending" in q:
        pending = [
            e
            for e in authorized_expenses
            if e["status"] in ("Pending Approval", "Submitted")
        ]
        if not pending:
            return {
                "answer": f"0 expenses are currently pending approval in {scope_label} records.",
                "data_period": full_period,
                "supporting_expenses": [],
            }
        total = sum(Decimal(str(e["amount_in_inr"])) for e in pending)
        return {
            "answer": f"Found {len(pending)} pending claims totaling ₹{total:,.2f}.",
            "data_period": full_period,
            "supporting_expenses": pending,
        }

    if "duplicate" in q:
        dups = [
            e
            for e in authorized_expenses
            if any(f.get("flag_type") == "duplicate" for f in e.get("flags", []))
        ]
        if not dups:
            return {
                "answer": f"No duplicate receipts detected in {scope_label} records.",
                "data_period": full_period,
                "supporting_expenses": [],
            }
        return {
            "answer": f"Detected {len(dups)} claim(s) flagged as potential duplicates.",
            "data_period": full_period,
            "supporting_expenses": dups,
        }

    if "above" in q or "over" in q or ">" in q:
        digits = "".join(ch if ch.isdigit() or ch == "." else " " for ch in q.replace(",", "")).split()
        threshold = Decimal(digits[0]) if digits else Decimal("5000")
        matched = [
            e for e in authorized_expenses if Decimal(str(e["amount_in_inr"])) > threshold
        ]
        if not matched:
            return {
                "answer": f"No expenses above ₹{threshold:,.2f} were found in {scope_label} records.",
                "data_period": full_period,
                "supporting_expenses": [],
            }
        return {
            "answer": f"Found {len(matched)} claim(s) strictly above ₹{threshold:,.2f}.",
            "data_period": full_period,
            "supporting_expenses": matched,
        }

    total_all = sum(Decimal(str(e["amount_in_inr"])) for e in authorized_expenses)
    return {
        "answer": (
            f"Analyzed {len(authorized_expenses)} authorized records ({full_period}) "
            f"totaling ₹{total_all:,.2f}."
        ),
        "data_period": full_period,
        "supporting_expenses": authorized_expenses[:10],
    }
