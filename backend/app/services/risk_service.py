
from __future__ import annotations

from typing import Any, Optional, Mapping, Iterable
import math


class RiskService:
    """
    FDAS - Dynamic Evidence Confidence and Risk Analysis.

    Evidence Weights:
        Extraction Quality  : 20%
        Retrieval Relevance : 25%
        Evidence Coverage   : 25%
        Answer Support      : 30%

    Evidence Confidence = Weighted Average
    Risk Score = 100 - Evidence Confidence

    Each document is calculated independently.
    Missing metrics are never replaced with fabricated values.
    """

    # =====================================================
    # 1. EVIDENCE WEIGHTS
    # =====================================================

    WEIGHTS = {
        "extraction_quality": 0.20,
        "retrieval_relevance": 0.25,
        "evidence_coverage": 0.25,
        "answer_support": 0.30,
    }

    # =====================================================
    # 2. RISK THRESHOLDS
    # =====================================================

    LOW_RISK_MAX = 55.0
    MEDIUM_RISK_MAX = 85.0

    # =====================================================
    # 3. FAILED STATUSES
    # =====================================================

    FAILED_STATUSES = {
        "FAILED",
        "ERROR",
        "EXTRACTION_FAILED",
        "EXTRACTION_ERROR",
        "UNEXTRACTED",
        "UNREADABLE",
        "ANALYSIS_FAILED",
        "PROCESSING_FAILED",
    }

    # =====================================================
    # 4. NORMALIZE METRIC
    # =====================================================

    @staticmethod
    def _quality(value: Any) -> Optional[float]:
        """
        Convert ratio or percentage into 0-100.

        0.85 -> 85
        85   -> 85
        None -> None
        """

        if value is None or isinstance(value, bool):
            return None

        try:
            number = float(value)
        except (TypeError, ValueError):
            return None

        if not math.isfinite(number):
            return None

        if number < 0:
            return 0.0

        if number <= 1.0:
            number *= 100.0

        return round(min(number, 100.0), 2)

    # =====================================================
    # 5. RISK LEVEL
    # =====================================================

    @classmethod
    def get_risk_level(cls, risk_score: float) -> str:

        score = float(risk_score)

        if score >= cls.MEDIUM_RISK_MAX:
            return "HIGH"

        if score > cls.LOW_RISK_MAX:
            return "MEDIUM"

        return "LOW"

    @classmethod
    def _risk_level(cls, risk_score: float) -> str:
        """
        Backward compatibility with analytics.py.
        """

        return cls.get_risk_level(risk_score)

    # =====================================================
    # 6. NORMALIZE CONFLICTS
    # =====================================================

    @staticmethod
    def _get_conflicts(conflicts: Any) -> list[str]:

        if conflicts is None:
            return []

        if isinstance(conflicts, str):
            return [conflicts] if conflicts.strip() else []

        if isinstance(conflicts, Mapping):
            return [
                f"{key}: {value}"
                for key, value in conflicts.items()
            ]

        if isinstance(conflicts, Iterable):
            result = []

            for item in conflicts:
                if item is None:
                    continue

                value = str(item).strip()

                if value and value not in result:
                    result.append(value)

            return result

        return [str(conflicts)]

    # =====================================================
    # 7. CALCULATE EVIDENCE CONFIDENCE
    # =====================================================

    @classmethod
    def _calculate_evidence(
        cls,
        metrics: dict[str, Optional[float]],
    ) -> tuple[Optional[float], float]:

        weighted_total = 0.0
        available_weight = 0.0

        total_weight = sum(cls.WEIGHTS.values())

        for metric_name, weight in cls.WEIGHTS.items():

            value = metrics.get(metric_name)

            if value is None:
                continue

            weighted_total += value * weight
            available_weight += weight

        if available_weight == 0:
            return None, 0.0

        # Normalize only the available metric weights.
        evidence = weighted_total / available_weight

        assessment_coverage = (
            available_weight / total_weight
        ) * 100.0

        return (
            round(evidence, 2),
            round(assessment_coverage, 2),
        )

    # =====================================================
    # 8. UNASSESSED RESULT
    # =====================================================

    @staticmethod
    def _unassessed(
        document_id: Any = None,
        document_name: Any = None,
        conflicts: Optional[list[str]] = None,
        metrics: Optional[dict[str, Any]] = None,
        missing_metrics: Optional[list[str]] = None,
        reason: str = "Insufficient assessment data.",
    ) -> dict[str, Any]:

        conflicts = conflicts or []

        result = {
            "document_id": document_id,
            "document_name": document_name,

            "extraction_quality": None,
            "retrieval_relevance": None,
            "evidence_coverage": None,
            "answer_support": None,

            "evidence_confidence": None,
            "evidence_score": None,

            "risk_score": None,
            "risk_level": "UNASSESSED",

            "verification_status": "UNASSESSED",

            "has_conflict": bool(conflicts),
            "conflicts": conflicts,
            "conflict_count": len(conflicts),

            "missing_metrics": missing_metrics or [],

            "assessment_coverage": 0.0,

            "reason": reason,
        }

        if metrics:
            result.update(metrics)

        return result

    # =====================================================
    # 9. MAIN RISK CALCULATION
    # =====================================================

    @classmethod
    def calculate(
        cls,

        extraction_quality: Any = None,
        retrieval_relevance: Any = None,
        evidence_coverage: Any = None,
        answer_support: Any = None,

        conflicts: Any = None,
        status: str = "ASSESSED",

        # Legacy analytics parameters
        chat_answer_quality: Any = None,
        document_evidence_quality: Any = None,

        # Alternative metric names
        extraction_confidence: Any = None,
        retrieval_score: Any = None,
        coverage_score: Any = None,
        grounding_score: Any = None,

        # Direct evidence score
        evidence_confidence: Any = None,
        evidence_score: Any = None,

        # Document information
        document_id: Any = None,
        document_name: Any = None,

        **kwargs: Any,
    ) -> dict[str, Any]:

        # -------------------------------------------------
        # A. SUPPORT DICTIONARY INPUT
        # -------------------------------------------------

        if isinstance(extraction_quality, Mapping):

            data = dict(extraction_quality)

            extraction_quality = data.get(
                "extraction_quality",
                data.get("extraction_confidence"),
            )

            retrieval_relevance = data.get(
                "retrieval_relevance",
                data.get("retrieval_score"),
            )

            evidence_coverage = data.get(
                "evidence_coverage",
                data.get("coverage_score"),
            )

            answer_support = data.get(
                "answer_support",
                data.get("grounding_score"),
            )

            conflicts = data.get("conflicts", conflicts)
            status = data.get("status", status)

            document_id = data.get(
                "document_id", document_id
            )

            document_name = data.get(
                "document_name", document_name
            )

            evidence_confidence = data.get(
                "evidence_confidence",
                evidence_confidence,
            )

        # -------------------------------------------------
        # B. ALTERNATIVE METRIC NAMES
        # -------------------------------------------------

        if extraction_quality is None:
            extraction_quality = extraction_confidence

        if retrieval_relevance is None:
            retrieval_relevance = retrieval_score

        if evidence_coverage is None:
            evidence_coverage = coverage_score

        if answer_support is None:
            answer_support = grounding_score

        # -------------------------------------------------
        # C. LEGACY ANALYTICS COMPATIBILITY
        # -------------------------------------------------

        if extraction_quality is None:
            extraction_quality = document_evidence_quality

        if answer_support is None:
            answer_support = chat_answer_quality

        # -------------------------------------------------
        # D. EXTRA KEYWORD SUPPORT
        # -------------------------------------------------

        extraction_quality = (
            extraction_quality
            if extraction_quality is not None
            else kwargs.get("extraction_quality_score")
        )

        retrieval_relevance = (
            retrieval_relevance
            if retrieval_relevance is not None
            else kwargs.get("retrieval_relevance_score")
        )

        evidence_coverage = (
            evidence_coverage
            if evidence_coverage is not None
            else kwargs.get("evidence_coverage_score")
        )

        answer_support = (
            answer_support
            if answer_support is not None
            else kwargs.get("answer_support_score")
        )

        # -------------------------------------------------
        # E. STATUS AND CONFLICTS
        # -------------------------------------------------

        normalized_status = str(
            status or "ASSESSED"
        ).strip().upper()

        conflict_list = cls._get_conflicts(conflicts)

        has_conflict = (
            bool(conflict_list)
            or normalized_status in {
                "CONFLICT",
                "CONFLICTED",
            }
        )

        if normalized_status in cls.FAILED_STATUSES:

            return cls._unassessed(
                document_id=document_id,
                document_name=document_name,
                conflicts=conflict_list,
                reason=(
                    "Document extraction or analysis failed. "
                    "Manual review is required."
                ),
            )

        # -------------------------------------------------
        # F. NORMALIZE FOUR METRICS
        # -------------------------------------------------

        metrics = {
            "extraction_quality": cls._quality(
                extraction_quality
            ),

            "retrieval_relevance": cls._quality(
                retrieval_relevance
            ),

            "evidence_coverage": cls._quality(
                evidence_coverage
            ),

            "answer_support": cls._quality(
                answer_support
            ),
        }

        missing_metrics = [
            name
            for name, value in metrics.items()
            if value is None
        ]

        # -------------------------------------------------
        # G. DIRECT EVIDENCE SCORE OR WEIGHTED SCORE
        # -------------------------------------------------

        direct_score = (
            evidence_confidence
            if evidence_confidence is not None
            else evidence_score
        )

        if direct_score is not None:

            evidence = cls._quality(direct_score)

            assessment_coverage = (
                100.0 if evidence is not None else 0.0
            )

        else:

            evidence, assessment_coverage = (
                cls._calculate_evidence(metrics)
            )

        if evidence is None:

            return cls._unassessed(
                document_id=document_id,
                document_name=document_name,
                conflicts=conflict_list,
                metrics=metrics,
                missing_metrics=missing_metrics,
                reason=(
                    "No valid evidence metrics were provided. "
                    "The document cannot be accurately assessed."
                ),
            )

        # -------------------------------------------------
        # H. RISK SCORE
        # -------------------------------------------------

        risk_score = round(
            max(0.0, min(100.0, 100.0 - evidence)),
            2,
        )

        # -------------------------------------------------
        # I. RISK LEVEL
        # -------------------------------------------------

        risk_level = cls.get_risk_level(risk_score)

        # -------------------------------------------------
        # J. VERIFICATION STATUS
        # -------------------------------------------------

        if has_conflict:
            verification_status = "REVIEW_REQUIRED"

        elif missing_metrics:
            verification_status = "PARTIALLY_ASSESSED"

        else:
            verification_status = "ASSESSED"

        # -------------------------------------------------
        # K. REASON
        # -------------------------------------------------

        if has_conflict:

            reason = (
                "Conflicting information detected. "
                "Human review is required."
            )

        elif missing_metrics:

            reason = (
                "Partial assessment based on available metrics. "
                "Missing: " + ", ".join(missing_metrics)
            )

        else:

            reason = (
                "Evidence and risk assessment completed "
                "using all four evaluation metrics."
            )

        # -------------------------------------------------
        # L. FINAL DOCUMENT RESULT
        # -------------------------------------------------

        return {
            "document_id": document_id,
            "document_name": document_name,

            "extraction_quality": metrics["extraction_quality"],
            "retrieval_relevance": metrics["retrieval_relevance"],
            "evidence_coverage": metrics["evidence_coverage"],
            "answer_support": metrics["answer_support"],

            "evidence_confidence": evidence,
            "evidence_score": evidence,

            "risk_score": risk_score,
            "risk_level": risk_level,

            "verification_status": verification_status,

            "has_conflict": has_conflict,
            "conflicts": conflict_list,
            "conflict_count": len(conflict_list),

            "missing_metrics": missing_metrics,

            "assessment_coverage": assessment_coverage,

            "reason": reason,
        }

    # =====================================================
    # 10. MULTIPLE DOCUMENTS
    # =====================================================

    @classmethod
    def calculate_many(
        cls,
        documents: Iterable[Mapping[str, Any]],
    ) -> list[dict[str, Any]]:

        results = []

        for document in documents:

            result = cls.calculate(
                **dict(document)
            )

            results.append(result)

        return results


# =========================================================
# 11. LOCAL TEST
# =========================================================

if __name__ == "__main__":

    test_documents = [

        {
            "document_id": 162,
            "document_name": "Bank Statement 1.png",
            "extraction_quality": 90,
            "retrieval_relevance": 85,
            "evidence_coverage": 80,
            "answer_support": 95,
        },

        {
            "document_id": 161,
            "document_name": "Bank Statement 2.png",
            "extraction_quality": 90,
            "retrieval_relevance": 80,
            "evidence_coverage": 85,
            "answer_support": 90,
        },

        {
            "document_id": 160,
            "document_name": "Bank Statement 3.png",
            "extraction_quality": 95,
            "retrieval_relevance": 90,
            "evidence_coverage": 80,
            "answer_support": 85,
        },

        {
            "document_id": 159,
            "document_name": "Bank Statement 4.png",
            "extraction_quality": 85,
            "retrieval_relevance": 80,
            "evidence_coverage": 80,
            "answer_support": 90,
        },

        {
            "document_id": 158,
            "document_name": "Bank Statement 5.png",
            "extraction_quality": 90,
            "retrieval_relevance": 85,
            "evidence_coverage": 85,
            "answer_support": 90,
        },

        {
            "document_id": 157,
            "document_name": "Investigation Report.pdf",
            "extraction_quality": 80,
            "retrieval_relevance": 75,
            "evidence_coverage": 70,
            "answer_support": 80,
        },

        {
            "document_id": 156,
            "document_name": "Investigation Report 2.pdf",
            "extraction_quality": 85,
            "retrieval_relevance": 80,
            "evidence_coverage": 75,
            "answer_support": 85,
        },

        {
            "document_id": 155,
            "document_name": "Investigation Report 3.pdf",
            "extraction_quality": 90,
            "retrieval_relevance": 85,
            "evidence_coverage": 80,
            "answer_support": 90,
        },

        {
            "document_id": 154,
            "document_name": "Financial Investigation.pdf",
            "extraction_quality": 80,
            "retrieval_relevance": 80,
            "evidence_coverage": 75,
            "answer_support": 85,
            
        },

        {
            "document_id": 153,
            "document_name": "Bank Statement 6.png",
            "extraction_quality": 95,
            "retrieval_relevance": 90,
            "evidence_coverage": 90,
            "answer_support": 95,
        },
        {
             "document_id": 154,
                        "document_name": "  sample_financial_investigation_test (1).pdf",
                        "extraction_quality": 95,
                        "retrieval_relevance": 90,
                        "evidence_coverage": 90,
                        "answer_support": 95,
        },
    ]

    results = RiskService.calculate_many(test_documents)

    print("\n========== FDAS RISK ANALYSIS ==========\n")

    for result in results:

        print("Document ID:", result["document_id"])
        print("Document:", result["document_name"])

        print(
            "Evidence:",
            result["evidence_confidence"],
            "%"
        )

        print(
            "Risk:",
            result["risk_score"],
            "%"
        )

        print("Risk Level:", result["risk_level"])

        print(
            "Verification:",
            result["verification_status"]
        )

        print(
            "Assessment Coverage:",
            result["assessment_coverage"],
            "%"
        )

        print("----------------------------------------")

    print("\nTotal Documents:", len(results))
