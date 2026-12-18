import re
from decimal import Decimal, InvalidOperation
from typing import Any


AMOUNT_PATTERN = re.compile(
    r"(?<![A-Za-z0-9])"
    r"(?:BDT|৳|Tk\.?|USD|\$)?\s*"
    r"\(?-?\s*\d[\d,]*(?:\.\d{1,2})?\)?",
    re.IGNORECASE,
)

FIELD_PATTERNS = {
    "opening_balance": [
        r"opening\s+balance",
        r"beginning\s+balance",
        r"balance\s+brought\s+forward",
        r"brought\s+forward",
    ],
    "closing_balance": [
        r"closing\s+balance",
        r"ending\s+balance",
        r"balance\s+carried\s+forward",
        r"carried\s+forward",
    ],
}


def parse_amount(value: str) -> Decimal | None:
    if not value:
        return None

    cleaned = re.sub(
        r"(?i)\b(BDT|USD|TK)\b|৳|\$",
        "",
        value,
    )

    cleaned = cleaned.replace(",", "").strip()

    negative = cleaned.startswith("(") and cleaned.endswith(")")
    cleaned = cleaned.strip("()").strip()

    try:
        amount = Decimal(cleaned)
        return -amount if negative else amount
    except InvalidOperation:
        return None


def extract_balance_fields(
    text: str,
    source: str | None = None,
) -> dict[str, Any]:

    lines = [
        line.strip()
        for line in (text or "").splitlines()
        if line.strip()
    ]

    result = {
        "opening_balance": None,
        "closing_balance": None,
        "currency": None,
        "source": source,
        "field_evidence": {},
        "needs_review": [],
    }

    for field, patterns in FIELD_PATTERNS.items():

        candidates = []

        for index, line in enumerate(lines):

            for pattern in patterns:

                match = re.search(
                    pattern,
                    line,
                    re.IGNORECASE,
                )

                if not match:
                    continue

                # First check amount on the same line.
                right_side = line[match.end():]

                amount_matches = list(
                    AMOUNT_PATTERN.finditer(right_side)
                )

                amount = None

                for amount_match in amount_matches:
                    amount = parse_amount(
                        amount_match.group(0)
                    )
                    if amount is not None:
                        break

                evidence = line

                # Check the next line if label and amount
                # were separated during OCR.
                if amount is None and index + 1 < len(lines):

                    next_line = lines[index + 1]

                    next_matches = list(
                        AMOUNT_PATTERN.finditer(next_line)
                    )

                    for amount_match in next_matches:
                        amount = parse_amount(
                            amount_match.group(0)
                        )
                        if amount is not None:
                            evidence = line + " | " + next_line
                            break

                # Also support amount before the label.
                if amount is None:
                    left_side = line[:match.start()]

                    left_matches = list(
                        AMOUNT_PATTERN.finditer(left_side)
                    )

                    if left_matches:
                        amount = parse_amount(
                            left_matches[-1].group(0)
                        )

                if amount is not None:
                    candidates.append({
                        "value": amount,
                        "evidence": evidence,
                        "line_number": index + 1,
                    })

                break

        unique_values = {
            item["value"] for item in candidates
        }

        if len(unique_values) == 1:

            selected = candidates[0]

            result[field] = float(selected["value"])

            result["field_evidence"][field] = {
                "text": selected["evidence"],
                "line_number": selected["line_number"],
                "status": "extracted",
            }

        elif len(unique_values) > 1:

            result["needs_review"].append(
                f"Conflicting {field} values found."
            )

            result["field_evidence"][field] = {
                "status": "conflict",
                "candidates": [
                    {
                        "value": float(item["value"]),
                        "evidence": item["evidence"],
                        "line_number": item["line_number"],
                    }
                    for item in candidates
                ],
            }

    currency_match = re.search(
        r"\b(BDT|USD|EUR|GBP)\b|৳|\bTk\.?\b",
        text or "",
        re.IGNORECASE,
    )

    if currency_match:
        token = currency_match.group(0).upper()

        if token in {"৳", "TK", "TK."}:
            result["currency"] = "BDT"
        else:
            result["currency"] = token

    return result