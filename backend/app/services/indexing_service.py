
from __future__ import annotations
from typing import Any

class HumanReviewService:
    CONFIDENCE_THRESHOLD = 0.70
    RISK_THRESHOLD = 70.0
    RELEVANCE_THRESHOLD = 0.45

    @staticmethod
    def _number(value: Any) -> float | None:
        if value is None or isinstance(value, bool):
            return None
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _as_dict(value: Any) -> dict[str, Any]:
        return value if isinstance(value, dict) else {}

    @classmethod
    def decide(
        cls,
        verification: dict[str, Any] | None = None,
        risk: dict[str, Any] | None = None,
        query_assessment: dict[str, Any] | None = None,
        extraction: dict[str, Any] | None = None,
    ) -> dict[str, Any]:

        verification = cls._as_dict(verification)
        risk = cls._as_dict(risk)
        query = cls._as_dict(query_assessment)
        extraction = cls._as_dict(extraction)

        reasons = []

        relevant = query.get("is_relevant", query.get("relevant"))
        if relevant is False:
            reasons.append("Query is not relevant to uploaded documents.")

        if query.get("answerable") is False:
            reasons.append("Uploaded documents do not contain the answer.")

        if query.get("sufficient_evidence") is False:
            reasons.append("Relevant evidence is insufficient.")

        relevance = cls._number(
            query.get("relevance_score", query.get("similarity_score"))
        )
        if relevance is not None and relevance < cls.RELEVANCE_THRESHOLD:
            reasons.append("Retrieved content has low relevance.")

        status = str(verification.get("status") or "").upper()
        if status in {"FAILED", "UNVERIFIED", "REJECTED", "CONFLICT"}:
            reasons.append("Evidence could not be verified.")

        if verification.get("conflicts"):
            reasons.append("Conflicting evidence detected.")

        confidence = cls._number(verification.get("confidence"))
        if confidence is not None and confidence < cls.CONFIDENCE_THRESHOLD:
            reasons.append("Evidence confidence is too low.")

        risk_score = cls._number(risk.get("risk_score"))
        risk_level = str(
            risk.get("risk_level", risk.get("status", ""))
        ).upper()

        if risk_score is not None and risk_score >= cls.RISK_THRESHOLD:
            reasons.append("High risk score detected.")

        if risk_level in {"HIGH", "CRITICAL"}:
            reasons.append("High or critical risk detected.")

        extraction_status = str(
            extraction.get("extraction_status", extraction.get("status", ""))
        ).lower()

        if extraction_status in {"failed", "unreadable", "error"}:
            reasons.append("Document extraction failed.")

        if extraction.get("needs_human_review") is True:
            reasons.append("Document extraction requires human review.")

        if extraction.get("unreadable_pages") or extraction.get("unreadable_frames"):
            reasons.append("Some document pages or frames are unreadable.")

        reasons = list(dict.fromkeys(reasons))
        required = bool(reasons)

        message = (
            "Human review is required. The uploaded documents do not provide "
            "sufficient verified evidence for this question."
            if required else
            "Relevant evidence is available. Answer only the user's specific "
            "question using uploaded documents."
        )

        notification = None
        if required:
            notification = {
                "type": "HUMAN_REVIEW_REQUIRED",
                "title": "Human review required",
                "message": message,
                "reasons": reasons,
                "status": "PENDING",
                "visible_in_chat": True,
            }

        return {
            "required": required,
            "answer_allowed": not required,
            "message": message,
            "reasons": reasons,
            "notification": notification,
            "answer_policy": {
                "source": "uploaded_documents_only",
                "use_only_relevant_evidence": True,
                "answer_only_the_user_question": True,
                "include_unrelated_information": False,
                "add_unrequested_questions": False,
                "invent_missing_facts": False,
                "report_document_conflicts": True,
                "if_evidence_is_insufficient": "human_review",
            },
        }

    @classmethod
    def decide_for_chat(
        cls,
        query_assessment: dict[str, Any],
        verification: dict[str, Any] | None = None,
        risk: dict[str, Any] | None = None,
        extraction: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if not isinstance(query_assessment, dict):
            raise TypeError("query_assessment must be a dictionary.")

        return cls.decide(
            verification=verification,
            risk=risk,
            query_assessment=query_assessment,
            extraction=extraction,
        )
