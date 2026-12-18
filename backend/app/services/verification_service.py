
from __future__ import annotations

import re
from typing import Any


class VerificationService:
    VERIFIED = "VERIFIED"
    CONFLICT = "CONFLICT"
    INSUFFICIENT = "INSUFFICIENT_EVIDENCE"
    REVIEW = "REVIEW_REQUIRED"

    @staticmethod
    def _clean(value: Any) -> str:
        return " ".join(str(value or "").lower().split())

    @classmethod
    def verify(
        cls,
        evidence: list[dict[str, Any]],
        requirements: list[str] | None = None,
    ) -> dict[str, Any]:
        """
        Verify explicit requirements against extracted evidence.

        Evidence must contain document facts with a 'value' field.
        A requirement is not automatically supported merely because
        a document or fact exists.
        """

        requirements = [
            str(item).strip()
            for item in (requirements or [])
            if str(item).strip()
        ]

        facts: list[dict[str, Any]] = []

        for document in evidence or []:
            for fact in document.get("facts", []) or []:
                value = str(fact.get("value", "")).strip()

                if value:
                    facts.append(
                        {
                            "document_id": document.get("document_id"),
                            "filename": document.get("filename"),
                            "value": value,
                        }
                    )

        if not requirements:
            return {
                "status": cls.INSUFFICIENT,
                "confidence": None,
                "evidence_confidence": None,
                "risk_score": None,
                "risk_level": "UNASSESSED",
                "requirements_total": 0,
                "requirements_fulfilled": 0,
                "requirements": [],
                "claims": [],
                "conflicts": [],
                "human_review_required": True,
                "message": (
                    "No explicit requirements were provided. "
                    "Risk cannot be calculated reliably."
                ),
            }

        results: list[dict[str, Any]] = []

        for requirement in requirements:
            normalized_requirement = cls._clean(requirement)

            # Conservative baseline:
            # only mark supported when the full requirement text
            # appears in extracted evidence. This is not semantic
            # verification; review partial or differently worded facts.
            matches = [
                fact
                for fact in facts
                if normalized_requirement
                and normalized_requirement in cls._clean(fact["value"])
            ]

            fulfilled = bool(matches)

            results.append(
                {
                    "requirement": requirement,
                    "fulfilled": fulfilled,
                    "status": (
                        "FULFILLED" if fulfilled
                        else "NOT_VERIFIED"
                    ),
                    "supporting_evidence": matches[:10],
                    "reason": (
                        "Matching text was found in extracted evidence."
                        if fulfilled
                        else (
                            "No exact text match was found. "
                            "This does not prove the requirement is false."
                        )
                    ),
                }
            )

        total = len(results)
        fulfilled_count = sum(
            1 for item in results if item["fulfilled"]
        )

        confidence_percent = round(
            (fulfilled_count / total) * 100, 2
        )
        risk_score = round(100 - confidence_percent, 2)

        if fulfilled_count == total:
            status = cls.VERIFIED
        elif fulfilled_count == 0:
            status = cls.INSUFFICIENT
        else:
            status = cls.REVIEW

        # Exact text matching cannot reliably detect contradictions,
        # so a human review is required for financial decisions.
        return {
            "status": status,
            "confidence": round(confidence_percent / 100, 4),
            "evidence_confidence": confidence_percent,
            "risk_score": risk_score,
            "risk_level": (
                "CRITICAL" if risk_score >= 85
                else "HIGH" if risk_score >= 70
                else "MEDIUM" if risk_score >= 40
                else "LOW"
            ),
            "requirements_total": total,
            "requirements_fulfilled": fulfilled_count,
            "requirements": results,
            "claims": [
                {
                    "requirement": item["requirement"],
                    "supported": item["fulfilled"],
                }
                for item in results
            ],
            "conflicts": [],
            "human_review_required": True,
            "message": (
                "Requirement coverage is calculated from exact text "
                "matches. Human verification is required before "
                "making financial decisions."
            ),
        }
