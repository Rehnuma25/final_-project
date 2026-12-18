from __future__ import annotations

import hashlib
import json
import mimetypes
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Sequence

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.models.document import Document
from app.services.extraction_service import ExtractionService
from app.services.ingestion_service import IngestionService


class DocumentService:
    """
    Save, extract, assess, and register investigation documents.

    This service persists document records and extraction-quality metadata.
    It prepares documents for downstream chunking, embedding, retrieval,
    comparison, and chat workflows.

    It does not itself:
    - generate answers from documents;
    - compare documents or decide conflicting evidence;
    - create chat Human Review notifications;
    - generate downloadable PDF/DOCX/XLSX/CSV/PNG reports.

    Those actions belong to ChatService, HumanReviewService, and ReportService.
    """

    SUPPORTED_TYPES = {
        "pdf", "docx", "csv", "xlsx", "xls",
        "jpg", "jpeg", "png", "gif", "txt",
    }

    OCR_REVIEW_THRESHOLD = 60.0
    MAX_METADATA_JSON_CHARS = 100_000

    # ------------------------------------------------------------
    # FILE UTILITIES
    # ------------------------------------------------------------
    @staticmethod
    def calculate_sha256(file_path: str) -> str:
        digest = hashlib.sha256()
        with open(file_path, "rb") as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    @staticmethod
    def get_mime_type(filename: str) -> str:
        return (
            mimetypes.guess_type(filename)[0]
            or "application/octet-stream"
        )

    @classmethod
    def _normalize_file_type(cls, file_type: str) -> str:
        clean_type = str(file_type or "").lower().strip().lstrip(".")
        if clean_type not in cls.SUPPORTED_TYPES:
            raise ValueError(f"Unsupported file type: {clean_type or 'unknown'}")
        return clean_type

    @staticmethod
    def _safe_filename(filename: str | None) -> str:
        # Path.name removes directory components supplied in a client filename.
        safe_name = Path(filename or "unknown").name.strip()
        if not safe_name or safe_name in {".", ".."}:
            raise ValueError("A valid filename is required.")
        return safe_name

    @staticmethod
    def _json_safe(value: Any) -> Any:
        """Convert metadata to JSON-compatible values without failing a DB save."""
        try:
            json.dumps(value, ensure_ascii=False, default=str)
            return value
        except (TypeError, ValueError):
            return json.loads(
                json.dumps(value, ensure_ascii=False, default=str)
            )

    # ------------------------------------------------------------
    # EXTRACTION TEXT NORMALIZATION
    # ------------------------------------------------------------
    @staticmethod
    def extraction_to_text(
        result: dict[str, Any] | None,
    ) -> str | None:
        """Normalize extractor output into searchable text."""
        if not isinstance(result, dict) or result.get("error"):
            return None

        pages = result.get("pages")
        if isinstance(pages, list) and pages:
            page_parts: list[str] = []
            for item in pages:
                if not isinstance(item, dict):
                    continue
                value = str(item.get("text") or "").strip()
                if not value:
                    continue
                number = item.get("page", item.get("frame", "?"))
                page_parts.append(f"[Page/Frame {number}]\n{value}")

            if page_parts:
                return "\n\n".join(page_parts)

        for key in ("text", "extracted_text", "content"):
            value = result.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
            if isinstance(value, (dict, list)):
                serialized = json.dumps(
                    value,
                    ensure_ascii=False,
                    default=str,
                )
                if serialized.strip():
                    return serialized

        # Structured extractors may return analysis/profile fields without
        # a top-level text property. Exclude operational metadata.
        excluded = {
            "type", "method", "filename", "file_type", "file_size_bytes",
            "ocr_used", "confidence", "average_ocr_confidence",
            "ocr_confidence", "character_count", "page_count",
            "unreadable_pages", "unreadable_frames", "processed_page_numbers",
            "extraction_success", "needs_human_review",
            "low_confidence", "partial_processing",
        }
        structured = {
            key: value
            for key, value in result.items()
            if key not in excluded and value is not None
        }

        if not structured:
            return None

        serialized = json.dumps(
            structured,
            ensure_ascii=False,
            default=str,
        )
        return serialized.strip() or None

    # ------------------------------------------------------------
    # EXTRACTION METADATA / QUALITY
    # ------------------------------------------------------------
    @classmethod
    def _metadata(
        cls,
        result: dict[str, Any] | None,
    ) -> dict[str, Any]:
        """Keep compact extraction facts; full text stays in extracted_text."""
        if not isinstance(result, dict):
            return {}

        excluded = {
            "text", "extracted_text", "content", "pages", "frames",
        }
        metadata = {
            key: value
            for key, value in result.items()
            if key not in excluded
        }
        metadata = cls._json_safe(metadata)

        # Keep metadata reasonably bounded. Large extraction payloads belong
        # in extracted_text or source files, not a database JSON metadata field.
        try:
            serialized = json.dumps(
                metadata,
                ensure_ascii=False,
                default=str,
            )
            if len(serialized) > cls.MAX_METADATA_JSON_CHARS:
                return {
                    "metadata_truncated": True,
                    "original_metadata_characters": len(serialized),
                    "type": result.get("type"),
                    "method": result.get("method"),
                    "needs_human_review": result.get(
                        "needs_human_review",
                        False,
                    ),
                }
        except (TypeError, ValueError):
            return {"metadata_serialization_failed": True}

        return metadata

    @classmethod
    def _quality_fields(
        cls,
        result: dict[str, Any] | None,
        extracted_text: str | None,
    ) -> dict[str, Any]:
        result = result if isinstance(result, dict) else {}

        raw_confidence = result.get(
            "average_ocr_confidence",
            result.get(
                "ocr_confidence",
                result.get("confidence"),
            ),
        )
        try:
            confidence = (
                float(raw_confidence)
                if raw_confidence is not None
                else None
            )
        except (TypeError, ValueError):
            confidence = None

        unreadable = (
            result.get("unreadable_pages")
            or result.get("unreadable_frames")
            or []
        )
        if not isinstance(unreadable, list):
            unreadable = [unreadable]

        page_count = result.get("page_count")
        if page_count is None and isinstance(result.get("pages"), list):
            page_count = len(result["pages"])

        extraction_error = result.get("error") or result.get("ocr_error")
        explicitly_needs_review = bool(
            result.get("needs_human_review")
            or result.get("low_confidence")
            or result.get("partial_processing")
        )

        low_confidence = (
            confidence is not None
            and confidence < cls.OCR_REVIEW_THRESHOLD
        )
        has_unreadable_content = bool(unreadable)

        if extraction_error:
            extraction_status = "failed"
            document_status = "failed"
        elif not extracted_text:
            extraction_status = "unreadable"
            document_status = "unreadable"
        elif (
            explicitly_needs_review
            or has_unreadable_content
            or low_confidence
        ):
            extraction_status = "partial"
            document_status = "partial"
        else:
            extraction_status = "completed"
            document_status = "processed"

        needs_human_review = (
            bool(extraction_error)
            or not bool(extracted_text)
            or explicitly_needs_review
            or has_unreadable_content
            or low_confidence
        )

        metadata = cls._metadata(result)
        metadata["needs_human_review"] = needs_human_review
        metadata["review_reason"] = (
            "extraction_error" if extraction_error else
            "no_searchable_text" if not extracted_text else
            "unreadable_pages_or_frames" if has_unreadable_content else
            "low_ocr_confidence" if low_confidence else
            "extractor_review_flag" if explicitly_needs_review else
            None
        )

        return {
            "status": document_status,
            "extraction_status": extraction_status,
            "extraction_method": result.get("method"),
            "ocr_confidence": confidence,
            "unreadable_pages": unreadable,
            "page_count": page_count,
            "extraction_error": (
                str(extraction_error)[:4000]
                if extraction_error else None
            ),
            "extraction_metadata": metadata,
            "extracted_at": datetime.utcnow(),
        }

    # ------------------------------------------------------------
    # DATABASE RECORD
    # ------------------------------------------------------------
    @classmethod
    def create_document(
        cls,
        db: Session,
        investigation_id: int,
        filename: str,
        file_type: str,
        file_path: str,
        extraction_result: dict[str, Any] | None = None,
        mime_type: str | None = None,
        file_size: int | None = None,
        sha256_hash: str | None = None,
    ) -> Document:
        if investigation_id <= 0:
            raise ValueError("investigation_id must be a positive integer.")

        path = Path(file_path)
        if not path.is_file():
            raise ValueError(f"Stored file not found or invalid: {file_path}")

        clean_type = cls._normalize_file_type(file_type)
        safe_filename = cls._safe_filename(filename)
        extracted_text = cls.extraction_to_text(extraction_result)
        quality = cls._quality_fields(
            extraction_result,
            extracted_text,
        )

        document = Document(
            investigation_id=investigation_id,
            filename=safe_filename,
            file_type=clean_type,
            mime_type=mime_type or cls.get_mime_type(safe_filename),
            file_size=(
                file_size
                if file_size is not None
                else path.stat().st_size
            ),
            storage_path=str(path.resolve()),
            sha256_hash=(
                sha256_hash
                or cls.calculate_sha256(str(path))
            ),
            extracted_text=extracted_text,
            **quality,
        )

        try:
            db.add(document)
            db.commit()
            db.refresh(document)
            return document
        except Exception:
            db.rollback()
            raise

    # ------------------------------------------------------------
    # PROCESS EXISTING FILE
    # ------------------------------------------------------------
    @classmethod
    async def process_file_path(
        cls,
        db: Session,
        investigation_id: int,
        file_path: str,
        filename: str,
        file_type: str,
    ) -> Document:
        path = Path(file_path)
        clean_type = cls._normalize_file_type(file_type)

        if not path.is_file():
            raise ValueError(f"File not found: {file_path}")

        try:
            result = ExtractionService.extract(
                str(path),
                clean_type,
            )
            if not isinstance(result, dict):
                raise ValueError("Extractor returned an invalid result.")
        except Exception as exc:
            # Keep the source file and persist its extraction failure so that
            # a review workflow can be triggered downstream.
            result = {
                "type": clean_type,
                "method": "failed",
                "error": str(exc),
                "needs_human_review": True,
            }

        return cls.create_document(
            db=db,
            investigation_id=investigation_id,
            filename=filename,
            file_type=clean_type,
            file_path=str(path),
            extraction_result=result,
        )

    # ------------------------------------------------------------
    # INSPECT DOCUMENT AGAIN
    # ------------------------------------------------------------
    @classmethod
    def inspect_document(
        cls,
        document: Document,
    ) -> dict[str, Any]:
        path = Path(document.storage_path)
        if not path.is_file():
            raise ValueError(
                f"Stored file not found: {document.storage_path}"
            )

        return ExtractionService.extract(
            str(path),
            document.file_type,
        )

    # ------------------------------------------------------------
    # UPLOAD ONE DOCUMENT
    # ------------------------------------------------------------
    @classmethod
    async def process_upload(
        cls,
        db: Session,
        investigation_id: int,
        upload_file: UploadFile,
    ) -> Document:
        if investigation_id <= 0:
            raise ValueError("investigation_id must be a positive integer.")

        filename = cls._safe_filename(upload_file.filename)
        extension = IngestionService.validate_file(filename)
        clean_type = cls._normalize_file_type(extension)

        storage_dir = (
            Path("storage")
            / "uploads"
            / str(investigation_id)
        )
        storage_dir.mkdir(parents=True, exist_ok=True)

        # Unique physical filename prevents a later upload with the same
        # original filename from overwriting an earlier investigation file.
        suffix = Path(filename).suffix.lower()
        stored_name = f"{uuid.uuid4().hex}{suffix}"
        destination = storage_dir / stored_name

        file_size, file_hash = await IngestionService.save_file(
            upload_file,
            destination,
        )

        try:
            result = ExtractionService.extract(
                str(destination),
                clean_type,
            )
            if not isinstance(result, dict):
                raise ValueError("Extractor returned an invalid result.")
        except Exception as exc:
            result = {
                "type": clean_type,
                "method": "failed",
                "error": str(exc),
                "needs_human_review": True,
            }

        return cls.create_document(
            db=db,
            investigation_id=investigation_id,
            filename=filename,
            file_type=clean_type,
            file_path=str(destination),
            extraction_result=result,
            mime_type=(
                upload_file.content_type
                or cls.get_mime_type(filename)
            ),
            file_size=file_size,
            sha256_hash=file_hash,
        )

    # ------------------------------------------------------------
    # UPLOAD MULTIPLE DOCUMENTS
    # ------------------------------------------------------------
    @classmethod
    async def process_uploads(
        cls,
        db: Session,
        investigation_id: int,
        upload_files: Sequence[UploadFile],
    ) -> list[Document]:
        """
        Process a batch of files for one investigation.

        Files are processed sequentially to avoid loading many large files
        into memory simultaneously. Each successful upload is committed as
        its own document record.
        """
        if not upload_files:
            return []

        documents: list[Document] = []
        for upload_file in upload_files:
            document = await cls.process_upload(
                db=db,
                investigation_id=investigation_id,
                upload_file=upload_file,
            )
            documents.append(document)

        return documents
