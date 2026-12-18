
from __future__ import annotations

from typing import Any
from inspect import signature

from app.services.normalization_service import (
    NormalizationService,
)

from app.services.verification_service import (
    VerificationService,
)

from app.services.risk_service import (
    RiskService,
)

from app.services.human_review_service import (
    HumanReviewService,
)

from app.services.audit_service import (
    AuditService,
)


class InvestigationAnalysisService:
    """
    Central Investigation Analysis Pipeline.

    Workflow:
        Document Preparation
        -> Normalization
        -> Query-Based Verification
        -> Evidence Calculation
        -> Risk Calculation
        -> Human Review
        -> Audit Report

    Document upload alone never creates an evidence score.
    """

    @staticmethod
    def analyze(
        investigation_id: int,
        evidence_documents: list[dict[str, Any]],
        query: str | None = None,
    ) -> dict[str, Any]:

        # --------------------------------------------------
        # 1. NORMALIZE DOCUMENTS
        # --------------------------------------------------

        normalized = []

        for document in evidence_documents:

            normalized.append(
                NormalizationService.normalize(
                    document
                )
            )

        # --------------------------------------------------
        # 2. INITIAL VERIFICATION STATUS
        # --------------------------------------------------

        if not query or not query.strip():

            verification = {
                "status": "UNASSESSED",
                "verification_completed": False,
                "relevant_evidence_found": False,
                "answer_grounding_score": None,
                "conflicts": [],
                "reason": (
                    "No user query provided. "
                    "Document evidence verification has not started."
                ),
            }

        else:

            # Check whether VerificationService supports query
            verify_parameters = signature(
                VerificationService.verify
            ).parameters

            supports_query = (
                "query" in verify_parameters
                or any(
                    parameter.kind.name == "VAR_KEYWORD"
                    for parameter in verify_parameters.values()
                )
            )

            if supports_query:

                verification = VerificationService.verify(
                    normalized,
                    query=query,
                )

            else:

                # Backward compatibility with the old method.
                # Its result alone is NOT considered query verification.
                verification = VerificationService.verify(
                    normalized
                )

        # --------------------------------------------------
        # 3. EXTRACT VERIFIED QUERY RESULT
        # --------------------------------------------------

        if not isinstance(verification, dict):
            verification = {}

        verification_status = str(
            verification.get("status", "UNASSESSED")
        ).strip().upper()

        verification_completed = (
            verification.get("verification_completed") is True
        )

        relevant_evidence_found = (
            verification.get("relevant_evidence_found") is True
        )

        answer_grounding_score = verification.get(
            "answer_grounding_score"
        )

        conflicts = verification.get("conflicts", [])

        # --------------------------------------------------
        # 4. RISK AND EVIDENCE CALCULATION
        # --------------------------------------------------

        risk = RiskService.calculate(
            answer_grounding_score=answer_grounding_score,
            query=query,
            relevant_evidence_found=relevant_evidence_found,
            verification_completed=verification_completed,
            status=verification_status,
            conflicts=conflicts,
        )

        # --------------------------------------------------
        # 5. HUMAN REVIEW
        # --------------------------------------------------

        human_review = HumanReviewService.decide(
            verification,
            risk,
        )

        # --------------------------------------------------
        # 6. AUDIT REPORT
        # --------------------------------------------------

        report = AuditService.build_report(
            investigation_id=investigation_id,
            evidence=normalized,
            verification=verification,
            risk=risk,
            human_review=human_review,
        )

        # --------------------------------------------------
        # 7. FINAL RESPONSE
        # --------------------------------------------------

        if not isinstance(report, dict):
            report = {}

        report.update({
            "investigation_id": investigation_id,

            "query": query,

            "evidence_score": risk["evidence_score"],

            "evidence_confidence": risk["evidence_confidence"],

            "risk_score": risk["risk_score"],

            "risk_level": risk["risk_level"],

            "verification_status": risk["verification_status"],

            "has_conflict": risk["has_conflict"],

            "conflicts": risk["conflicts"],

            "reason": risk["reason"],

            "chat_answer_quality": None,

            "document_evidence_quality": None,

            "message": risk["message"],
        })

        return report
