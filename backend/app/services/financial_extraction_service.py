from __future__ import annotations

from typing import Any

from app.services.financial_field_extractor import extract_balance_fields
from app.services.transaction_parser import parse_transaction_rows


class FinancialExtractionService:
    """Combine rule-based financial field and transaction extraction."""

    @staticmethod
    def analyze_text(
        text: str,
        *,
        source: str | None = None,
        page_number: int | None = None,
    ) -> dict[str, Any]:
        if not isinstance(text, str) or not text.strip():
            return {
                "source": source,
                "page_number": page_number,
                "status": "no_text",
                "balances": {
                    "opening_balance": None,
                    "closing_balance": None,
                    "currency": None,
                    "field_evidence": {},
                    "needs_review": ["No extracted text was provided."],
                },
                "transaction_analysis": {
                    "transactions": [],
                    "transaction_count": 0,
                    "count_status": "not_detected",
                    "source": source,
                },
            }

        balances = extract_balance_fields(text, source=source)
        transaction_analysis = parse_transaction_rows(text, source=source)

        needs_review = list(balances.get("needs_review", []))
        if transaction_analysis["count_status"] != "candidate_count":
            needs_review.append("No transaction rows were confidently detected.")
        else:
            needs_review.append(
                "Transaction count is a candidate count and requires table-level verification."
            )

        return {
            "source": source,
            "page_number": page_number,
            "status": "needs_review" if needs_review else "extracted",
            "balances": balances,
            "transaction_analysis": transaction_analysis,
            "needs_review": needs_review,
        }

    @staticmethod
    def analyze_pages(
        pages: list[dict[str, Any]],
        *,
        source: str | None = None,
    ) -> dict[str, Any]:
        """Analyze page records shaped like {'page': 1, 'text': '...'}."""
        results = []
        for page in pages:
            page_text = str(page.get("text") or "")
            page_number = page.get("page") or page.get("page_number")
            results.append(
                FinancialExtractionService.analyze_text(
                    page_text,
                    source=source,
                    page_number=page_number,
                )
            )

        combined_text = "\n\n".join(
            str(page.get("text") or "") for page in pages
        )
        combined = FinancialExtractionService.analyze_text(
            combined_text,
            source=source,
        )
        combined["page_results"] = results
        return combined
