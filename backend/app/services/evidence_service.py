
from __future__ import annotations

from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.models.document import Document
from app.services.extraction_service import ExtractionService
from app.services.data_engine import DataEngine


class EvidenceService:
    """
    Evidence Preparation and Extraction Validation Service.

    IMPORTANT:
    Uploading a document does NOT create verified evidence.

    This service only:
    1. Extracts document information.
    2. Validates extracted content.
    3. Preserves document provenance.
    4. Prepares extracted content for RAG retrieval.

    Final Evidence Score must be calculated only after
    query-based answer verification.
    """

    TEXT_TYPES = {
        "pdf",
        "docx",
        "txt",
    }

    IMAGE_TYPES = {
        "jpg",
        "jpeg",
        "png",
        "gif",
    }

    STRUCTURED_TYPES = {
        "csv",
        "xlsx",
        "xls",
    }

    FAILED_STATUSES = {
        "FAILED",
        "ERROR",
        "EXTRACTION_FAILED",
        "UNEXTRACTED",
        "EXTRACTION_ERROR",
    }

    # --------------------------------------------------
    # 1. Document Metadata
    # --------------------------------------------------

    @staticmethod
    def _document_base(document: Document) -> dict[str, Any]:

        return {
            "document_id": document.id,
            "filename": document.filename,
            "file_type": document.file_type,
            "sha256": document.sha256_hash,
            "status": document.status,
            "storage_path": document.storage_path,
        }

    # --------------------------------------------------
    # 2. Resolve Document Path
    # --------------------------------------------------

    @staticmethod
    def _resolve_path(document: Document) -> Path:

        path = Path(document.storage_path)

        if not path.exists():

            raise FileNotFoundError(
                f"Stored file not found: {document.storage_path}"
            )

        if not path.is_file():

            raise ValueError(
                f"Invalid document path: {document.storage_path}"
            )

        return path

    # --------------------------------------------------
    # 3. Validate Extracted Content
    # --------------------------------------------------

    @classmethod
    def _has_meaningful_content(
        cls,
        result: Any,
    ) -> bool:
        """
        Check whether actual document content was extracted.

        Metadata alone does not count as extracted evidence.
        """

        if result is None:
            return False

        # Empty strings are not content
        if isinstance(result, str):

            return bool(result.strip())

        # Boolean values are not document content
        if isinstance(result, bool):
            return False

        # Numeric values
        if isinstance(result, (int, float)):

            return result != 0

        # Lists and tuples
        if isinstance(result, (list, tuple)):

            return any(
                cls._has_meaningful_content(item)
                for item in result
            )

        # Dictionary results from extraction engines
        if isinstance(result, dict):

            # Explicit failure
            result_status = str(
                result.get("status", "")
            ).strip().upper()

            if result_status in cls.FAILED_STATUSES:
                return False

            if result.get("success") is False:
                return False

            # Fields that may contain actual document content
            content_keys = {
                "text",
                "extracted_text",
                "full_text",
                "raw_text",
                "document_text",
                "content",
                "extracted_content",
                "ocr_text",
                "recognized_text",
                "text_content",
                "paragraphs",
                "pages",
                "page_content",
                "chunks",
                "blocks",
                "tables",
                "rows",
                "records",
                "data",
                "values",
                "cells",
                "sample_rows",
                "preview",
                "sample_data",
                "extracted_data",
                "sheets",
                "sheet_data",
            }

            for key in content_keys:

                if key in result:

                    if cls._has_meaningful_content(
                        result[key]
                    ):
                        return True

            # Structured data may provide row/column metadata
            row_count = (
                result.get("row_count")
                or result.get("total_rows")
                or result.get("rows_count")
            )

            columns = (
                result.get("columns")
                or result.get("column_names")
                or result.get("headers")
            )

            try:

                if (
                    row_count is not None
                    and int(row_count) > 0
                    and cls._has_meaningful_content(columns)
                ):
                    return True

            except (TypeError, ValueError):
                pass

            return False

        # Pandas DataFrame or similar tabular object
        if hasattr(result, "empty"):

            try:

                return not result.empty

            except Exception:
                return False

        # Unknown result types should not automatically
        # be considered extracted evidence.
        return False

    # --------------------------------------------------
    # 4. Extraction Result
    # --------------------------------------------------

    @classmethod
    def _build_result(
        cls,
        base: dict[str, Any],
        evidence_type: str,
        inspection: Any,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:

        has_content = cls._has_meaningful_content(
            inspection
        )

        result = {
            **base,
            "evidence_type": evidence_type,
            "inspection": inspection,

            # Extraction status only.
            # This is NOT the final evidence score.
            "has_extracted_content": has_content,

            "extraction_status": (
                "EXTRACTED"
                if has_content
                else "UNEXTRACTED"
            ),

            # Query verification has not happened yet.
            "verification_status": "UNASSESSED",

            "evidence_score": None,
            "risk_score": None,
            "risk_level": "UNASSESSED",
        }

        if extra:
            result.update(extra)

        return result

    # --------------------------------------------------
    # 5. Prepare One Document
    # --------------------------------------------------

    @classmethod
    def prepare_document(
        cls,
        document: Document,
    ) -> dict[str, Any]:
        """
        Extract and validate one document.

        Uploading or extracting does not generate
        a verified Evidence Score.
        """

        base = cls._document_base(document)

        # Check previous document processing failure
        document_status = str(
            document.status or ""
        ).strip().upper()

        if document_status in cls.FAILED_STATUSES:

            return {
                **base,
                "has_extracted_content": False,
                "extraction_status": "UNEXTRACTED",
                "verification_status": "UNASSESSED",
                "evidence_score": None,
                "risk_score": None,
                "risk_level": "UNASSESSED",
                "error": "Document processing previously failed.",
            }

        path = cls._resolve_path(document)

        file_type = (
            str(document.file_type or "")
            .lower()
            .lstrip(".")
        )

        # --------------------------------------------------
        # TEXT / PDF / DOCX
        # --------------------------------------------------

        if file_type in cls.TEXT_TYPES:

            inspection = ExtractionService.extract(
                str(path),
                file_type,
            )

            return cls._build_result(
                base=base,
                evidence_type="text",
                inspection=inspection,
            )

        # --------------------------------------------------
        # IMAGE / OCR
        # --------------------------------------------------

        if file_type in cls.IMAGE_TYPES:

            inspection = ExtractionService.extract(
                str(path),
                file_type,
            )

            return cls._build_result(
                base=base,
                evidence_type="image",
                inspection=inspection,
            )

        # --------------------------------------------------
        # CSV
        # --------------------------------------------------

        if file_type == "csv":

            inspection = DataEngine.inspect_csv(
                str(path)
            )

            profile = DataEngine.profile_csv(
                str(path)
            )

            quality = DataEngine.csv_quality(
                str(path)
            )

            # Validate actual extracted/tabular information
            has_content = (
                cls._has_meaningful_content(inspection)
                or cls._has_meaningful_content(profile)
            )

            result = cls._build_result(
                base=base,
                evidence_type="structured",
                inspection=inspection,
                extra={
                    "profile": profile,
                    "quality": quality,
                },
            )

            result["has_extracted_content"] = has_content

            result["extraction_status"] = (
                "EXTRACTED"
                if has_content
                else "UNEXTRACTED"
            )

            return result

        # --------------------------------------------------
        # EXCEL
        # --------------------------------------------------

        if file_type in {"xlsx", "xls"}:

            inspection = DataEngine.inspect_excel(
                str(path)
            )

            profile = DataEngine.profile_excel(
                str(path),
                sample_rows=100,
            )

            has_content = (
                cls._has_meaningful_content(inspection)
                or cls._has_meaningful_content(profile)
            )

            result = cls._build_result(
                base=base,
                evidence_type="structured",
                inspection=inspection,
                extra={
                    "profile": profile,
                },
            )

            result["has_extracted_content"] = has_content

            result["extraction_status"] = (
                "EXTRACTED"
                if has_content
                else "UNEXTRACTED"
            )

            return result

        raise ValueError(
            f"Unsupported evidence type: {file_type}"
        )

    # --------------------------------------------------
    # 6. Prepare Investigation Documents
    # --------------------------------------------------

    @classmethod
    def prepare_investigation(
        cls,
        db: Session,
        investigation_id: int,
    ) -> dict[str, Any]:
        """
        Prepare documents belonging to one investigation.

        Only documents with actual extracted content
        are included in the usable evidence collection.

        No final Evidence or Risk Score is generated here.
        """

        documents = (
            db.query(Document)
            .filter(
                Document.investigation_id
                == investigation_id
            )
            .order_by(Document.id.asc())
            .all()
        )

        if not documents:

            return {
                "investigation_id": investigation_id,
                "document_count": 0,
                "processed_count": 0,
                "failed_count": 0,
                "unextracted_count": 0,
                "evidence": [],
                "errors": [],
                "verification_status": "UNASSESSED",
                "evidence_score": None,
                "risk_score": None,
                "risk_level": "UNASSESSED",
                "message": "No documents found.",
            }

        evidence = []
        errors = []
        unextracted_documents = []

        successful_count = 0

        for document in documents:

            try:

                result = cls.prepare_document(document)

                if result.get("has_extracted_content") is True:

                    # Actual extracted content only
                    evidence.append(result)

                    successful_count += 1

                else:

                    # Do not count as usable evidence
                    unextracted_documents.append({
                        "document_id": document.id,
                        "filename": document.filename,
                        "extraction_status": "UNEXTRACTED",
                        "verification_status": "UNASSESSED",
                    })

            except Exception as exc:

                errors.append({
                    "document_id": document.id,
                    "filename": document.filename,
                    "error": str(exc),
                    "extraction_status": "FAILED",
                    "verification_status": "UNASSESSED",
                })

        failed_count = len(errors)

        unextracted_count = len(
            unextracted_documents
        )

        if successful_count == 0:

            overall_status = "UNASSESSED"

            message = (
                "No usable document content was extracted. "
                "Evidence verification cannot start."
            )

        else:

            overall_status = "READY_FOR_VERIFICATION"

            message = (
                "Document extraction completed. "
                "Query-based evidence verification is still required."
            )

        return {
            "investigation_id": investigation_id,

            "document_count": len(documents),

            # Successfully extracted documents
            "processed_count": successful_count,

            "failed_count": failed_count,

            "unextracted_count": unextracted_count,

            # Only usable extracted documents
            "evidence": evidence,

            "errors": errors,

            "unextracted_documents": unextracted_documents,

            # No automatic evidence score on upload
            "verification_status": overall_status,

            "evidence_score": None,

            "risk_score": None,

            "risk_level": "UNASSESSED",

            "message": message,
        }
