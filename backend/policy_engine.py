from datetime import date
from decimal import Decimal
from typing import Dict, List

FX_RATES_TO_INR: Dict[str, Decimal] = {
    "INR": Decimal("1.00"),
    "USD": Decimal("84.50"),
    "EUR": Decimal("91.20"),
    "GBP": Decimal("106.80"),
}


def convert_to_inr(amount: Decimal, currency: str) -> Decimal:
    rate = FX_RATES_TO_INR.get(currency, Decimal("1.00"))
    return (amount * rate).quantize(Decimal("0.01"))


def evaluate_expense_policies(
    *,
    merchant: str,
    expense_date: date,
    amount_in_inr: Decimal,
    category_name: str,
    has_receipt: bool,
    existing_expenses: List[dict],
    rules: List[dict],
    current_expense_id: str | None = None,
) -> List[dict]:
    flags: List[dict] = []

    # 1. Receipt mandatory threshold check
    receipt_rule = next(
        (r for r in rules if r["category_name"] == "General" and r["enabled"]), None
    )
    if receipt_rule and not has_receipt and amount_in_inr > Decimal(str(receipt_rule["limit_amount_inr"])):
        flags.append(
            {
                "flag_type": "missing_receipt",
                "severity": "violation",
                "title": "Receipt Mandatory Threshold Exceeded",
                "reason": (
                    f"Claim of ₹{amount_in_inr:,.2f} exceeds ₹{Decimal(str(receipt_rule['limit_amount_inr'])):,.2f} "
                    "no-receipt threshold. Digital receipt attachment is required."
                ),
            }
        )

    # 2. Category policy limit check
    cat_rule = next(
        (r for r in rules if r["category_name"] == category_name and r["enabled"]), None
    )
    if cat_rule and amount_in_inr > Decimal(str(cat_rule["limit_amount_inr"])):
        flags.append(
            {
                "flag_type": "policy_limit",
                "severity": "violation",
                "title": f"{cat_rule['name']} Exceeded",
                "reason": (
                    f"{category_name} claim of ₹{amount_in_inr:,.2f} exceeds the configured "
                    f"limit of ₹{Decimal(str(cat_rule['limit_amount_inr'])):,.2f}."
                ),
            }
        )

    # 3. Duplicate receipt detection (merchant + date + amount)
    norm_merchant = merchant.strip().lower()
    for exp in existing_expenses:
        if current_expense_id and str(exp["id"]) == current_expense_id:
            continue
        if (
            exp["merchant"].strip().lower() == norm_merchant
            and str(exp["expense_date"]) == str(expense_date)
            and abs(Decimal(str(exp["amount_in_inr"])) - amount_in_inr) < Decimal("1.00")
        ):
            flags.append(
                {
                    "flag_type": "duplicate",
                    "severity": "violation",
                    "title": "Potential Duplicate Receipt Detected",
                    "reason": (
                        f"Matches existing claim {exp['claim_code']} ({exp['merchant']} on "
                        f"{exp['expense_date']} for ₹{Decimal(str(exp['amount_in_inr'])):,.2f}). "
                        "Retained for manual reviewer verification."
                    ),
                    "matched_expense_id": str(exp["id"]),
                }
            )
            break

    # 4. Weekend spend anomaly
    if expense_date.weekday() in (5, 6):
        day_name = "Saturday" if expense_date.weekday() == 5 else "Sunday"
        flags.append(
            {
                "flag_type": "anomaly",
                "severity": "warning",
                "title": "Weekend Spend Anomaly",
                "reason": f"Transaction occurred on a {day_name} ({expense_date}), outside standard weekday activity.",
            }
        )

    # 5. 3x Category historical average spike
    peers = [
        Decimal(str(e["amount_in_inr"]))
        for e in existing_expenses
        if e["category_name"] == category_name
        and (not current_expense_id or str(e["id"]) != current_expense_id)
    ]
    if len(peers) >= 2:
        avg = sum(peers) / Decimal(len(peers))
        if avg > 0 and amount_in_inr >= avg * Decimal("3.0"):
            flags.append(
                {
                    "flag_type": "anomaly",
                    "severity": "warning",
                    "title": "Unusual Spend Spike (3x+ Category Average)",
                    "reason": (
                        f"Amount ₹{amount_in_inr:,.2f} is {(amount_in_inr / avg):.1f}x higher than "
                        f"the {category_name} average of ₹{avg:,.2f}."
                    ),
                }
            )

    return flags
