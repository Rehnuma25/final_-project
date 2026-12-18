import re

from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any


DATE_PATTERN = re.compile(
    r"(?<!\d)"
    r"(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}"
    r"|\d{4}[-/]\d{1,2}[-/]\d{1,2})"
    r"(?!\d)"
)

TRANSACTION_ID_PATTERN = re.compile(
    r"\b(?:TXN|TRX|REF|FT|UTR)"
    r"[-_ ]?[A-Z0-9]{3,}\b",
    re.IGNORECASE,
)

AMOUNT_PATTERN = re.compile(
    r"(?<!\w)-?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?"
    r"|(?<!\w)-?\d+(?:\.\d{1,2})?"
)

BALANCE_PATTERN = re.compile(
    r"\b(opening|closing|available|ledger|current)"
    r"\s+balance\b"
    r"|\bbalance\s+(brought|carried)\s+forward\b",
    re.IGNORECASE,
)

SUMMARY_PATTERN = re.compile(
    r"\b(total|subtotal|opening|closing)\b",
    re.IGNORECASE,
)

HEADER_PATTERN = re.compile(
    r"^\s*(date|description|particulars|"
    r"debit|credit|balance|transaction)\s*$",
    re.IGNORECASE,
)


def parse_decimal(value: str) -> Decimal | None:
    try:
        return Decimal(value.replace(",", ""))
    except (InvalidOperation, AttributeError):
        return None


def normalize_date(value: str) -> str:

    formats = [
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%Y-%m-%d",
        "%Y/%m/%d",
        "%d/%m/%y",
        "%d-%m-%y",
    ]

    for fmt in formats:
        try:
            return datetime.strptime(
                value,
                fmt,
            ).date().isoformat()

        except ValueError:
            continue

    return value


def parse_transaction_rows(
    text: str,
    source: str | None = None,
) -> dict[str, Any]:

    transactions = []
    skipped_lines = []

    lines = (text or "").splitlines()

    for line_number, raw_line in enumerate(
        lines,
        start=1,
    ):

        line = " ".join(raw_line.split()).strip()

        if not line:
            continue

        if HEADER_PATTERN.fullmatch(line):
            continue

        if BALANCE_PATTERN.search(line):
            continue

        date_match = DATE_PATTERN.search(line)

        if not date_match:
            continue

        if SUMMARY_PATTERN.search(line):
            skipped_lines.append({
                "line_number": line_number,
                "text": line,
                "reason": "Summary or balance line",
            })
            continue

        amount_matches = list(
            AMOUNT_PATTERN.finditer(line)
        )

        amounts = []

        for match in amount_matches:
            value = parse_decimal(match.group(0))

            if value is not None:
                amounts.append(float(value))

        if not amounts:
            continue

        id_match = TRANSACTION_ID_PATTERN.search(line)

        transaction = {
            "transaction_id": (
                id_match.group(0)
                if id_match else None
            ),
            "date": normalize_date(
                date_match.group(0)
            ),
            "amount_candidates": amounts,
            "description": line,
            "source": source,
            "line_number": line_number,
        }

        transactions.append(transaction)

    return {
        "transactions": transactions,
        "transaction_count": len(transactions),
        "count_status": (
            "candidate_count"
            if transactions
            else "not_detected"
        ),
        "source": source,
        "skipped_lines": skipped_lines,
        "limitations": [
            "This is a line-based candidate count.",
            "Multi-line and misaligned tables require "
            "table-level verification.",
            "Do not treat candidate count as verified "
            "transaction count.",
        ],
    }