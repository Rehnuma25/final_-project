
from __future__ import annotations

import json
import math
import re

from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Mapping
import logging
logger = logging.getLogger("fdas.analytics")

import jwt

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session

from app.api.auth import ALGORITHM, SECRET_KEY
from app.database.postgres import get_db

from app.models.document import Document
from app.models.investigation import Investigation
from app.models.financial_transaction import FinancialTransaction
from app.models.user import User

from app.services.extraction_service import ExtractionService
from app.services.risk_service import RiskService


router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"],
)


TXN_PATTERN = re.compile(
    r"\bTXN[-\s]?\d+\b",
    re.IGNORECASE,
)

AMOUNT_PATTERN = re.compile(
    r"\$\s*([\d,]+(?:\.\d{1,2})?)"
    r"|([\d,]+(?:\.\d{1,2})?)\s*(?:USD|dollars?)\b",
    re.IGNORECASE,
)

STATUS_PATTERNS = (
    ("Pending Review", re.compile(r"\bpending\s+review\b", re.I)),
    ("Flagged", re.compile(r"\bflagged\b", re.I)),
    ("Rejected", re.compile(r"\brejected\b", re.I)),
    ("Pending", re.compile(r"\bpending\b", re.I)),
    ("Approved", re.compile(r"\bapproved\b", re.I)),
)


# =========================================================
# GENERAL HELPERS
# =========================================================

def _number(value: Any, default: float = 0.0) -> float:
    try:
        result = float(
            str(value)
            .replace(",", "")
            .replace("$", "")
            .strip()
        )

        if not math.isfinite(result):
            return default

        return result

    except (TypeError, ValueError):
        return default


def _iso(value: Any) -> str | None:
    if value is None:
        return None

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    return str(value)


def _risk_level(score: float) -> str:
    return RiskService._risk_level(
        max(0.0, min(100.0, _number(score)))
    )


def _calculate_risk(
    evidence_confidence: float,
    status: str = "VERIFIED",
    conflicts: list[str] | None = None,
) -> dict[str, Any]:

    evidence = max(
        0.0,
        min(100.0, _number(evidence_confidence)),
    )

    risk_score = round(100.0 - evidence, 2)

    conflict_list = conflicts or []

    has_conflict = (
        bool(conflict_list)
        or str(status).upper() in {
            "CONFLICT",
            "CONFLICTED",
        }
    )

    return {
        "evidence_confidence": round(evidence, 2),
        "evidence_score": round(evidence, 2),
        "risk_score": risk_score,
        "risk_level": _risk_level(risk_score),
        "verification_status": (
            "CONFLICT" if has_conflict else status
        ),
        "has_conflict": has_conflict,
        "conflicts": conflict_list,
        "reason": (
            "Transaction risk is calculated from "
            "the completeness of extracted transaction fields."
        ),
    }


# =========================================================
# TRANSACTION EXTRACTION
# =========================================================

def _extract_amount(region: str) -> float | None:

    match = AMOUNT_PATTERN.search(region)

    if not match:
        return None

    raw = match.group(1) or match.group(2)

    if not raw:
        return None

    value = _number(raw, default=-1.0)

    return value if value >= 0 else None


def _extract_status(region: str) -> str | None:

    for label, pattern in STATUS_PATTERNS:
        if pattern.search(region):
            return label

    return None


def _extract_vendor(
    region: str,
    transaction_id: str,
) -> str | None:

    labelled = re.search(
        r"\bvendor\b\s*[:\\-]\s*"
        r"([A-Za-z0-9][A-Za-z0-9 &.,'()/**\\\**_-]{1,80})",
        region,
        re.IGNORECASE,
    )

    if labelled:

        value = labelled.group(1).strip(
            " \t\r\n|;,. "
        )

        value = re.split(
            r"\b(category|amount|status|invoice|date)\b",
            value,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0].strip(" \t\r\n|;,.")

        if value:
            return value[:100]

    for line in region.splitlines():

        if transaction_id.lower() not in line.lower():
            continue

        parts = re.split(
            r"\s{2,}|\t|\s+",
            line.strip(),
        )

        for part in parts:

            part = part.strip(" |;,")

            if not part:
                continue

            if transaction_id.lower() in part.lower():
                continue

            if re.search(r"\$|USD|TXN-\d+", part, re.I):
                continue

            if re.search(
                r"\b(row|date|transaction|vendor|category|amount|"
                r"status|invoice|approved|pending|flagged)\b",
                part,
                re.I,
            ):
                continue

            if len(part) >= 3:
                return part[:100]

    return None


def _extract_transactions(
    text: str,
) -> list[dict[str, Any]]:

    if not text or not text.strip():
        return []

    transactions = []

    for match in TXN_PATTERN.finditer(text):

        transaction_id = re.sub(
            r"\s+",
            "-",
            match.group(0),
        ).upper()

        start = max(
            0,
            match.start() - 180,
        )

        end = min(
            len(text),
            match.end() + 260,
        )

        region = text[start:end]

        amount = _extract_amount(region)
        status = _extract_status(region)
        vendor = _extract_vendor(
            region,
            transaction_id,
        )

        fields_found = sum(
            value is not None
            for value in (amount, status, vendor)
        )

        confidence = round(
            (fields_found / 3.0) * 100.0,
            2,
        )

        if status in {
            "Flagged",
            "Rejected",
            "Pending Review",
            "Pending",
        }:
            verification_status = "REVIEW_REQUIRED"

        elif fields_found == 3:
            verification_status = "VERIFIED"

        else:
            verification_status = "INSUFFICIENT_EVIDENCE"

        risk = _calculate_risk(
            confidence,
            verification_status,
        )

        evidence = [
            {
                "field": "Transaction ID",
                "value": transaction_id,
                "description": (
                    "Transaction ID extracted from document text."
                ),
                "excerpt": region[:500],
            }
        ]

        if amount is not None:
            evidence.append({
                "field": "Amount",
                "value": f"${amount:,.2f}",
                "description": (
                    "Amount found near the transaction ID."
                ),
            })

        if status:
            evidence.append({
                "field": "Status",
                "value": status,
                "description": (
                    "Status found near the transaction ID."
                ),
            })

        if vendor:
            evidence.append({
                "field": "Vendor",
                "value": vendor,
                "description": (
                    "Vendor-like text extracted from the nearby "
                    "record; verify it against the original document."
                ),
            })

        transactions.append({
            "transaction_id": transaction_id,
            "vendor": vendor,
            "amount": amount,
            "status": status,
            "risk_score": risk["risk_score"],
            "risk_level": risk["risk_level"],
            "verification_status": verification_status,
            "evidence_confidence": confidence,
            "reason": (
                "Risk is based on extracted fields and verification "
                "status. Review the original source before making "
                "a decision."
            ),
            "evidence": evidence,
        })

    return transactions


# =========================================================
# ROLE NORMALIZATION
# =========================================================

def _normalize_role(value: Any) -> str:

    role = (
        str(value or "")
        .strip()
        .lower()
        .replace("-", "_")
        .replace(" ", "_")
    )

    if role in {"admin", "administrator"}:
        return "admin"

    if role in {
        "manager",
        "manager2",
        "investigation_manager",
    }:
        return "manager"

    if role in {
        "employee",
        "user",
        "staff",
    }:
        return "employee"

    return role


# =========================================================
# AUTHENTICATION
# =========================================================

def _authenticated_user(
    authorization: str | None,
    db: Session,
) -> User:

    if (
        not authorization
        or not authorization.startswith("Bearer ")
    ):
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
        )

    token = authorization.split(" ", 1)[1].strip()

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )

        user_id = int(payload["sub"])

    except (
        jwt.PyJWTError,
        KeyError,
        TypeError,
        ValueError,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token.",
        )

    user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    if user is None or not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive or unavailable.",
        )

    db_role = _normalize_role(user.role)

    token_role = _normalize_role(
        payload.get("role")
    )

    if db_role not in {
        "admin",
        "manager",
        "employee",
    }:
        raise HTTPException(
            status_code=403,
            detail="Your account role is not allowed to view analytics.",
        )

    if token_role and token_role != db_role:
        raise HTTPException(
            status_code=403,
            detail="Account role changed. Please log in again.",
        )

    return user


# =========================================================
# DOCUMENT TEXT
# =========================================================

MIME_TO_EXT = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/msword": "doc",
    "text/csv": "csv",
    "text/plain": "txt",
    "image/png": "png",
    "image/jpeg": "jpg",
}


def _resolve_file_type(document: Document, path: Path | None) -> str:
    # 1) real file extension is the most reliable
    if path is not None and path.suffix:
        return path.suffix.lower().lstrip(".")

    filename = str(getattr(document, "filename", "") or "")
    if Path(filename).suffix:
        return Path(filename).suffix.lower().lstrip(".")

    raw = str(getattr(document, "file_type", "") or "").lower().strip()
    if raw in MIME_TO_EXT:
        return MIME_TO_EXT[raw]
    if "/" in raw:
        raw = raw.rsplit("/", 1)[-1]
    return raw.lstrip(".")


def _get_document_extraction(document: Document) -> dict[str, Any]:
    """
    Returns {"text": str, "confidence": float|None, "error": str|None}
    Never swallows errors silently.
    """
    stored = str(getattr(document, "extracted_text", None) or "").strip()
    if stored:
        return {"text": stored, "confidence": None, "error": None}

    storage_path = getattr(document, "storage_path", None)
    if not storage_path:
        return {"text": "", "confidence": None, "error": "no storage_path"}

    path = Path(str(storage_path))
    if not path.is_file():
        return {"text": "", "confidence": None, "error": f"file not found: {path}"}

    file_type = _resolve_file_type(document, path)

    try:
        result = ExtractionService.extract(str(path), file_type)
    except Exception as exc:
        logger.exception("Extraction failed doc=%s type=%s", document.id, file_type)
        return {"text": "", "confidence": None, "error": f"{type(exc).__name__}: {exc}"}

    if not isinstance(result, dict):
        return {"text": "", "confidence": None, "error": "extract() did not return dict"}

    text_value = result.get("text") or result.get("extracted_text") or ""
    if isinstance(text_value, (dict, list)):
        text_value = json.dumps(text_value, ensure_ascii=False, default=str)

    confidence = None
    for key in ("confidence", "ocr_confidence", "extraction_confidence", "extraction_quality"):
        if result.get(key) is not None:
            confidence = result.get(key)
            break

    return {"text": str(text_value).strip(), "confidence": confidence, "error": None}


def _get_document_text(document: Document) -> str:
    return _get_document_extraction(document)["text"]
# =========================================================
# READ SAVED QUALITY METRICS
# =========================================================

def _saved_quality(
    document: Document,
    names: tuple[str, ...],
) -> float | None:

    containers: list[Any] = [
        document,
        getattr(document, "analysis_result", None),
        getattr(document, "analysis_metadata", None),
        getattr(document, "processing_metadata", None),
        getattr(document, "metadata_json", None),
        getattr(document, "extraction_metadata", None),
    ]

    for container in containers:

        if isinstance(container, str):
            try:
                container = json.loads(container)
            except (TypeError, ValueError):
                continue

        if isinstance(container, Mapping):

            for name in names:

                value = container.get(name)

                if value is None:
                    continue

                parsed = _number(
                    value,
                    default=-1.0,
                )

                if 0.0 <= parsed <= 1.0:
                    return round(parsed * 100.0, 2)

                if 0.0 <= parsed <= 100.0:
                    return round(parsed, 2)

        elif container is not None:

            for name in names:

                value = getattr(
                    container,
                    name,
                    None,
                )

                if value is None:
                    continue

                parsed = _number(
                    value,
                    default=-1.0,
                )

                if 0.0 <= parsed <= 1.0:
                    return round(parsed * 100.0, 2)

                if 0.0 <= parsed <= 100.0:
                    return round(parsed, 2)

    return None


# =========================================================
# DOCUMENT EVIDENCE INPUTS
# =========================================================
def _text_extraction_quality(text: str) -> float | None:
    """
    Real signal from the extracted text itself (not invented):
    share of characters that are readable (no replacement chars / control junk).
    """
    if not text or not text.strip():
        return None

    total = len(text)
    bad = sum(
        1 for c in text
        if c == "\ufffd" or (not c.isprintable() and not c.isspace())
    )
    return round((1.0 - bad / total) * 100.0, 2)


def _chunk_coverage(document: Document) -> float | None:
    pairs = (
        ("indexed_chunks", "total_chunks"),
        ("indexed_chunk_count", "chunk_count"),
    )
    for done_name, total_name in pairs:
        done = getattr(document, done_name, None)
        total = getattr(document, total_name, None)
        if done is not None and total:
            try:
                return round(min(float(done) / float(total), 1.0) * 100.0, 2)
            except (TypeError, ValueError, ZeroDivisionError):
                pass
    return None


def _document_quality_inputs(
    document: Document,
    extracted_text: str,
    extraction_confidence: Any = None,
) -> dict[str, Any]:

    sources: list[str] = []

    extraction_quality = _saved_quality(
        document,
        (
            "extraction_quality", "extraction_confidence", "ocr_confidence",
            "average_ocr_confidence", "document_quality",
        ),
    )
    if extraction_quality is not None:
        sources.append("saved_extraction_quality")

    # fallback 1: confidence returned by ExtractionService
    if extraction_quality is None and extraction_confidence is not None:
        value = _number(extraction_confidence, default=-1.0)
        if 0.0 <= value <= 1.0:
            extraction_quality = round(value * 100.0, 2)
        elif 0.0 <= value <= 100.0:
            extraction_quality = round(value, 2)
        if extraction_quality is not None:
            sources.append("extraction_service_confidence")

    # fallback 2: native PDF / DOCX / CSV text quality
    if extraction_quality is None and extracted_text.strip():
        extraction_quality = _text_extraction_quality(extracted_text)
        if extraction_quality is not None:
            sources.append("derived_from_extracted_text")

    retrieval_relevance = _saved_quality(
        document, ("retrieval_relevance", "retrieval_score"),
    )
    evidence_coverage = _saved_quality(
        document, ("evidence_coverage", "coverage_score"),
    )
    if evidence_coverage is None:
        evidence_coverage = _chunk_coverage(document)
        if evidence_coverage is not None:
            sources.append("derived_from_chunk_counts")

    answer_support = _saved_quality(
        document, ("answer_support", "grounding_score"),
    )

    extraction_status = str(getattr(document, "extraction_status", "") or "").strip().upper()
    document_status = str(getattr(document, "status", "") or "").strip().upper()

    failed_statuses = {
        "FAILED", "ERROR", "UNREADABLE", "EXTRACTION_FAILED",
        "UNEXTRACTED", "EXTRACTION_ERROR", "ANALYSIS_FAILED",
    }

    failed_reason = None
    if extraction_status in failed_statuses:
        failed_reason = f"extraction_status={extraction_status}"
    elif document_status in failed_statuses:
        failed_reason = f"status={document_status}"
    elif not extracted_text.strip():
        failed_reason = "extracted text is empty"

    status = "EXTRACTION_FAILED" if failed_reason else "ASSESSED"

    logger.info(
        "RISK INPUT doc=%s type=%s status=%s reason=%s eq=%s rr=%s ec=%s as=%s text_len=%s",
        getattr(document, "id", None),
        getattr(document, "file_type", None),
        status, failed_reason,
        extraction_quality, retrieval_relevance,
        evidence_coverage, answer_support,
        len(extracted_text),
    )

    return {
        "extraction_quality": extraction_quality,
        "retrieval_relevance": retrieval_relevance,
        "evidence_coverage": evidence_coverage,
        "answer_support": answer_support,
        "status": status,
        "evidence_source": (
            "+".join(sources) if sources else "persisted_evaluation_metrics"
        ),
    }


# =========================================================
# RISK DASHBOARD API
# =========================================================

@router.get("/risk-dashboard")
def get_risk_dashboard(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:

    user = _authenticated_user(
        authorization,
        db,
    )

    documents_query = (
        db.query(Document)
        .join(
            Investigation,
            Document.investigation_id == Investigation.id,
        )
    )

    if _normalize_role(user.role) != "admin":

        documents_query = documents_query.filter(
            Investigation.created_by == user.id
        )

    documents = (
        documents_query
        .order_by(Document.id.desc())
        .all()
    )
    
    all_records: list[dict[str, Any]] = []
    
    grouped: dict[
        int,
        list[dict[str, Any]]
    ] = defaultdict(list)
    
    extraction_cache: dict[int, dict[str, Any]] = {}

    def _extraction_for(doc: Document) -> dict[str, Any]:
        key = int(doc.id)
        if key not in extraction_cache:
            extraction_cache[key] = _get_document_extraction(doc)
        return extraction_cache[key]

    # -----------------------------------------------------
    # EXTRACT TRANSACTION RECORDS
    # -----------------------------------------------------

    for document in documents:

        document_id = int(document.id)

        filename = str(
            getattr(document, "filename", None)
            or f"Document {document_id}"
        )

        extracted_text = _extraction_for(document)["text"]

        created_at = _iso(
            getattr(document, "updated_at", None)
            or getattr(document, "created_at", None)
        )

        for transaction in _extract_transactions(
            extracted_text
        ):

            record = {
                **transaction,
                "document_id": document_id,
                "document_name": filename,
                "filename": filename,
                "updated_at": created_at,
            }

            for item in record["evidence"]:
                item["filename"] = filename
                item["document_id"] = document_id

            all_records.append(record)

            grouped[document_id].append(record)

    # -----------------------------------------------------
    # CROSS DOCUMENT CONFLICT DETECTION
    # -----------------------------------------------------

    by_id: dict[
        str,
        list[dict[str, Any]]
    ] = defaultdict(list)

    for record in all_records:
        by_id[record["transaction_id"]].append(record)

    for transaction_id, occurrences in by_id.items():

        signatures = {
            (
                round(_number(record["amount"]), 2)
                if record["amount"] is not None
                else None,

                (record["vendor"] or "")
                .strip()
                .casefold()
                or None,
            )
            for record in occurrences
        }

        if (
            len(occurrences) > 1
            and len(signatures) > 1
        ):

            reason = (
                f"Conflicting extracted values for "
                f"{transaction_id} were found across documents."
            )

            for record in occurrences:

                risk = _calculate_risk(
                    _number(record["evidence_confidence"]),
                    "CONFLICT",
                    [reason],
                )

                record["risk_score"] = risk["risk_score"]
                record["risk_level"] = risk["risk_level"]
                record["verification_status"] = "CONFLICT"
                record["reason"] = reason

                record["evidence"].append({
                    "field": "Cross-document conflict",
                    "value": transaction_id,
                    "description": reason,
                    "filename": record["document_name"],
                    "document_id": record["document_id"],
                })

    # -----------------------------------------------------
    # DOCUMENT LEVEL RISK AND EVIDENCE
    # -----------------------------------------------------

    document_results = []

    for document in documents:

        document_id = int(document.id)

        filename = str(
            getattr(document, "filename", None)
            or f"Document {document_id}"
        )

        records = grouped.get(
            document_id,
            [],
        )

        updated_at = _iso(
            getattr(document, "updated_at", None)
            or getattr(document, "created_at", None)
        )

        extracted_text = _get_document_text(document)

        extraction = _extraction_for(document)
        extracted_text = extraction["text"]

        quality_inputs = _document_quality_inputs(
            document,
            extracted_text,
            extraction_confidence=extraction["confidence"],
        )

        has_conflict = any(
            record.get("verification_status") == "CONFLICT"
            for record in records
        )

        conflict_list = (
            ["Cross-document conflict"]
            if has_conflict
            else []
        )

        risk_status = quality_inputs["status"]

        if risk_status != "EXTRACTION_FAILED" and has_conflict:
            risk_status = "CONFLICT"

        document_risk = RiskService.calculate(
            extraction_quality=quality_inputs["extraction_quality"],
            retrieval_relevance=quality_inputs["retrieval_relevance"],
            evidence_coverage=quality_inputs["evidence_coverage"],
            answer_support=quality_inputs["answer_support"],
            conflicts=conflict_list,
            status=risk_status,
        )

        document_results.append({
            "document_id": document_id,
            "document_name": filename,
            "filename": filename,

            "risk_score": document_risk["risk_score"],
            "risk_level": document_risk["risk_level"],

            "verification_status": document_risk["verification_status"],

            "evidence_confidence": document_risk["evidence_confidence"],
            "evidence_score": document_risk["evidence_score"],

            "extraction_quality": document_risk["extraction_quality"],
            "retrieval_relevance": document_risk["retrieval_relevance"],
            "evidence_coverage": document_risk["evidence_coverage"],
            "answer_support": document_risk["answer_support"],

            # Legacy keys retained for frontend compatibility.
            "chat_answer_quality": None,
            "document_evidence_quality": document_risk["extraction_quality"],

            "evidence_source": quality_inputs["evidence_source"],

            "has_conflict": document_risk["has_conflict"],
            "conflicts": document_risk["conflicts"],

            "missing_metrics": document_risk.get(
                "missing_metrics",
                [],
            ),

            "transaction_count": len(records),

            "evidence": [
                evidence
                for record in records
                for evidence in record["evidence"]
            ][:20],

            "reason": document_risk["reason"],
            "updated_at": updated_at,
        })

    # -----------------------------------------------------
    # RISK SUMMARY
    # -----------------------------------------------------

    scores = [
        float(item["risk_score"])
        for item in document_results
        if item["risk_score"] is not None
    ]

    low_count = sum(
        score <= 55
        for score in scores
    )

    medium_count = sum(
        55 < score < 85
        for score in scores
    )

    high_count = sum(
        score >= 85
        for score in scores
    )

    average_risk = (
        round(sum(scores) / len(scores), 2)
        if scores
        else None
    )

    risk_trend = []

    for item in reversed(document_results):

        if item["risk_score"] is not None:

            name = item["document_name"]

            risk_trend.append({
                "label": (
                    name
                    if len(name) <= 18
                    else name[:15] + "..."
                ),
                "risk_score": item["risk_score"],
            })

    latest_evidence = sorted(
        all_records,
        key=lambda item: (
            item.get("updated_at") or "",
            int(item.get("document_id") or 0),
        ),
        reverse=True,
    )[:5]

    documents_flagged = sum(
        1
        for item in document_results
        if item["risk_level"] in {"HIGH", "CRITICAL"}
    )

    documents_unassessed = sum(
        1
        for item in document_results
        if item["risk_level"] == "UNASSESSED"
    )

    pending_review_count = sum(
        1
        for record in all_records
        if record["verification_status"] in {
            "REVIEW_REQUIRED",
            "INSUFFICIENT_EVIDENCE",
            "CONFLICT",
        }
    )

    return {
        "viewer_role": user.role,
        "viewer_user_id": user.id,

        "chat_quality_is_separate": True,
        "risk_calculation": "RiskService",

        "evidence_weights": {
            "extraction_quality": 0.20,
            "retrieval_relevance": 0.25,
            "evidence_coverage": 0.25,
            "answer_support": 0.30,
        },

        "generated_at": (
            datetime.utcnow().isoformat(
                timespec="seconds"
            ) + "Z"
        ),

        "documents_analyzed": len(documents),
        "documents_with_findings": len(grouped),
        "documents_flagged": documents_flagged,
        "documents_unassessed": documents_unassessed,

        "transactions_analyzed": len(all_records),
        "pending_review_count": pending_review_count,

        "average_risk_score": average_risk,

        "low_risk_count": low_count,
        "medium_risk_count": medium_count,
        "high_risk_count": high_count,
        "critical_risk_count": 0,

        "records": all_records,
        "documents": document_results,

        "risk_trend": risk_trend,
        "latest_evidence": latest_evidence,
    }


# =========================================================
# MANAGER DASHBOARD API
# =========================================================

@router.get("/manager-dashboard")
def manager_dashboard(
    period: str = Query(
        "monthly",
        pattern="^(daily|weekly|monthly)$",
    ),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:

    user = _authenticated_user(
        authorization,
        db,
    )

    if _normalize_role(user.role) not in {
        "manager",
        "admin",
    }:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to view this dashboard.",
        )

    today = date.today()

    # -----------------------------------------------------
    # DATE RANGE
    # -----------------------------------------------------

    if period == "monthly":

        start = today.replace(day=1)

        for _ in range(11):
            start = (
                start - timedelta(days=1)
            ).replace(day=1)

        bucket_keys: list[str] = []

        year = start.year
        month = start.month

        for _ in range(12):

            bucket_keys.append(
                f"{year:04d}-{month:02d}"
            )

            month += 1

            if month == 13:
                month = 1
                year += 1

        def bucket_for(d: date) -> str:
            return f"{d.year:04d}-{d.month:02d}"

    elif period == "weekly":

        this_monday = (
            today - timedelta(days=today.weekday())
        )

        start = this_monday - timedelta(weeks=11)

        weeks = [
            (start + timedelta(weeks=i)).isocalendar()
            for i in range(12)
        ]

        bucket_keys = [
            f"{week.year}-W{week.week:02d}"
            for week in weeks
        ]

        def bucket_for(d: date) -> str:
            iso = d.isocalendar()
            return f"{iso.year}-W{iso.week:02d}"

    else:

        start = today - timedelta(days=29)

        bucket_keys = [
            (start + timedelta(days=i)).isoformat()
            for i in range(30)
        ]

        def bucket_for(d: date) -> str:
            return d.isoformat()

    # -----------------------------------------------------
    # VERIFIED TRANSACTIONS
    # -----------------------------------------------------

    records = (
        db.query(FinancialTransaction)
        .filter(
            FinancialTransaction.verification_status == "verified",
            FinancialTransaction.transaction_date >= start,
            FinancialTransaction.transaction_date <= today,
        )
        .all()
    )

    revenue_by_period: dict[str, float] = defaultdict(float)
    expenses_by_period: dict[str, float] = defaultdict(float)

    total_revenue = 0.0
    total_expenses = 0.0

    currency_data: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "revenue": 0.0,
            "expenses": 0.0,
            "revenue_by_period": defaultdict(float),
            "expenses_by_period": defaultdict(float),
        }
    )

    for record in records:

        if record.transaction_date is None:
            continue

        key = bucket_for(record.transaction_date)

        currency = str(
            getattr(record, "currency", None)
            or "UNKNOWN"
        ).upper()

        bucket = currency_data[currency]

        if record.classification == "income":

            amount = float(record.credit or 0)

            bucket["revenue_by_period"][key] += amount
            bucket["revenue"] += amount

            if currency == "BDT":
                revenue_by_period[key] += amount
                total_revenue += amount

        elif record.classification == "expense":

            amount = float(record.debit or 0)

            bucket["expenses_by_period"][key] += amount
            bucket["expenses"] += amount

            if currency == "BDT":
                expenses_by_period[key] += amount
                total_expenses += amount

    # -----------------------------------------------------
    # CASH FLOW AND PROFIT LOSS
    # -----------------------------------------------------

    cash_flow = []
    profit_loss = []

    for key in bucket_keys:

        income = round(
            revenue_by_period[key],
            2,
        )

        expenses = round(
            expenses_by_period[key],
            2,
        )

        if period == "daily":
            label = date.fromisoformat(key).strftime("%d %b")
        else:
            label = key

        cash_flow.append({
            "label": label,
            "income": income,
            "expenses": expenses,
        })

        profit_loss.append({
            "label": label,
            "revenue": income,
            "expenses": expenses,
            "profit": round(
                income - expenses,
                2,
            ),
        })

    # -----------------------------------------------------
    # PENDING APPROVALS
    # -----------------------------------------------------

    pending_query = (
        db.query(FinancialTransaction)
        .filter(
            FinancialTransaction.verification_status == "pending"
        )
        .all()
    )

    pending_approvals_by_currency: dict[str, int] = defaultdict(int)

    for pending_record in pending_query:

        currency = str(
            getattr(pending_record, "currency", None)
            or "UNKNOWN"
        ).upper()

        pending_approvals_by_currency[currency] += 1

    pending_approvals = pending_approvals_by_currency.get(
        "BDT",
        0,
    )

    # -----------------------------------------------------
    # CURRENCY BREAKDOWN
    # -----------------------------------------------------

    currency_breakdown = {}

    for currency, values in currency_data.items():

        currency_cash_flow = []
        currency_profit_loss = []

        for key in bucket_keys:

            income = round(
                values["revenue_by_period"][key],
                2,
            )

            expenses = round(
                values["expenses_by_period"][key],
                2,
            )

            label = (
                date.fromisoformat(key).strftime("%d %b")
                if period == "daily"
                else key
            )

            currency_cash_flow.append({
                "label": label,
                "income": income,
                "expenses": expenses,
            })

            currency_profit_loss.append({
                "label": label,
                "revenue": income,
                "expenses": expenses,
                "profit": round(
                    income - expenses,
                    2,
                ),
            })

        currency_breakdown[currency] = {
            "total_revenue": round(
                values["revenue"],
                2,
            ),

            "total_expenses": round(
                values["expenses"],
                2,
            ),

            "net_profit": round(
                values["revenue"] - values["expenses"],
                2,
            ),

            "cash_flow": currency_cash_flow,
            "profit_loss": currency_profit_loss,

            "pending_approvals": (
                pending_approvals_by_currency.get(
                    currency,
                    0,
                )
            ),
        }

    # -----------------------------------------------------
    # FINAL MANAGER DASHBOARD RESPONSE
    # -----------------------------------------------------

    return {
        "currency": "BDT",

        "total_revenue": round(
            total_revenue,
            2,
        ),

        "total_expenses": round(
            total_expenses,
            2,
        ),

        "net_profit": round(
            total_revenue - total_expenses,
            2,
        ),

        "cash_flow": cash_flow,
        "profit_loss": profit_loss,

        "pending_approvals": pending_approvals,

        "currency_breakdown": currency_breakdown,

        "pending_approvals_by_currency": dict(
            pending_approvals_by_currency
        ),
    }
