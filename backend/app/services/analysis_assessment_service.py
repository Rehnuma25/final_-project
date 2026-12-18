
from typing import Any
import re


class AnalysisAssessmentService:
    """
    Assess evidence coverage, extraction quality, conflicts,
    and human review requirements.

    Scores are operational indicators only.
    They are not factual confidence, fraud probability,
    or proof of transaction error.
    """

    AMOUNT_PATTERN = re.compile(
        r"(?:BDT|TK\.?|৳|USD|\$)\s*"
        r"([0-9][0-9,]*(?:\.\d{1,2})?)"
        r"|"
        r"([0-9][0-9,]*(?:\.\d{1,2})?)\s*"
        r"(?:BDT|TK\.?|৳|USD|\$)",
        re.IGNORECASE,
    )

    TRANSACTION_PATTERN = re.compile(
        r"\b(?:TXN[- ]?)?([A-Z0-9]{4,20})\b",
        re.IGNORECASE,
    )

    GENERIC_REFERENCES = {
        "CREDIT",
        "DEBIT",
        "AMOUNT",
        "DATE",
        "TOTAL",
        "ACCOUNT",
        "INVOICE",
    }

    @classmethod
    def _find_amounts(cls, text: str) -> set[str]:
        values: set[str] = set()

        for match in cls.AMOUNT_PATTERN.finditer(text or ""):
            raw = match.group(1) or match.group(2)

            try:
                values.add(
                    f"{float(raw.replace(',', '')):.2f}"
                )
            except (ValueError, TypeError):
                continue

        return values

    @classmethod
    def _find_conflicts(
        cls,
        contexts: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        """
        Detect possible conflicts when the same transaction
        reference appears with different amounts.

        This is a review signal, not proof of fraud or error.
        """

        records: dict[str, list[dict[str, Any]]] = {}

        for context in contexts:
            content = str(context.get("text") or "")

            for match in cls.TRANSACTION_PATTERN.finditer(content):
                transaction_ref = match.group(1).upper()

                if transaction_ref in cls.GENERIC_REFERENCES:
                    continue

                start = max(0, match.start() - 180)
                end = min(len(content), match.end() + 350)

                nearby_text = content[start:end]
                amounts = cls._find_amounts(nearby_text)

                if amounts:
                    records.setdefault(
                        transaction_ref, []
                    ).append({
                        "filename": context.get("filename"),
                        "amounts": sorted(amounts),
                    })

        conflicts = []

        for transaction_ref, entries in records.items():
            distinct_amounts = {
                amount
                for entry in entries
                for amount in entry["amounts"]
            }

            if len(distinct_amounts) > 1:
                conflicts.append({
                    "reference": transaction_ref,
                    "amounts": sorted(distinct_amounts),
                    "sources": entries,
                })

        return conflicts

    @classmethod
    def assess(
        cls,
        contexts: list[dict[str, Any]],
        documents: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:

        documents = documents or []

        reasons: list[str] = []
        review_reasons: list[str] = []

        source_files = {
            str(item.get("filename"))
            for item in contexts
            if item.get("filename")
        }

        low_ocr_files = []
        unreadable_pages = []

        for document in documents:
            confidence = document.get("ocr_confidence")

            if confidence is not None:
                try:
                    if float(confidence) < 60:
                        low_ocr_files.append(
                            str(
                                document.get("filename")
                                or "Unknown document"
                            )
                        )
                except (TypeError, ValueError):
                    low_ocr_files.append(
                        str(
                            document.get("filename")
                            or "Unknown document"
                        )
                    )

            unreadable_pages.extend(
                document.get("unreadable_pages") or []
            )

            if str(document.get("status", "")).lower() in {
                "failed",
                "unreadable",
                "partial",
            }:
                reasons.append(
                    "Document extraction status: "
                    f"{document.get('filename', 'Unknown document')}."
                )

                review_reasons.append(
                    "Check document extraction before relying "
                    "on its contents."
                )

        conflicts = cls._find_conflicts(contexts)

        if not contexts:
            reasons.append(
                "No supporting document evidence was retrieved."
            )

            review_reasons.append(
                "No source evidence is available."
            )

        if low_ocr_files:
            reasons.append(
                "Low OCR recognition confidence was reported."
            )

            review_reasons.append(
                "Review OCR extraction quality."
            )

        if unreadable_pages:
            reasons.append(
                "Some document pages could not be read."
            )

            review_reasons.append(
                "Inspect unreadable pages."
            )

        if conflicts:
            reasons.append(
                "Potentially conflicting transaction amounts were found."
            )

            review_reasons.append(
                "Verify the conflicting transaction values "
                "against the original documents."
            )

        extraction_problem = any(
            str(item.get("status", "")).lower()
            in {"failed", "unreadable", "partial"}
            for item in documents
        )

        required = bool(
            not contexts
            or low_ocr_files
            or unreadable_pages
            or conflicts
            or extraction_problem
        )

        # Retrieval coverage indicator only.
        # This is NOT an accuracy or confidence percentage.

        support_score = (
            0
            if not contexts
            else min(
                100,
                50 + (10 * max(0, len(source_files) - 1))
            )
        )

        if not contexts:
            support_level = "Insufficient"

        elif required:
            support_level = "Needs Review"

        else:
            support_level = "Retrieved"

        # Operational review-priority score.
        # This is NOT fraud probability.

        risk_score = 0

        if not contexts:
            risk_score += 60

        if low_ocr_files:
            risk_score += 15

        if unreadable_pages:
            risk_score += 15

        if conflicts:
            risk_score += 30

        if extraction_problem:
            risk_score += 15

        risk_score = min(100, risk_score)

        if risk_score >= 60:
            risk_level = "High"

        elif risk_score >= 25:
            risk_level = "Medium"

        else:
            risk_level = "Low"

        return {
            "evidence": {
                "support_score": support_score,
                "support_level": support_level,
                "source_count": len(source_files),
                "note": (
                    "Retrieval coverage indicator only. "
                    "It is not factual confidence or "
                    "probability of correctness."
                ),
            },

            "risk": {
                "risk_score": risk_score,
                "risk_level": risk_level,
                "risk_type": (
                    "Review priority, not confirmed fraud"
                ),
                "reasons": reasons,
            },

            "conflicts": conflicts,

            "human_review": {
                "required": required,
                "reasons": review_reasons,
            },
        }
