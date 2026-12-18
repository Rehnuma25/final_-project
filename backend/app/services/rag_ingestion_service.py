import csv
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.models.document import Document
from app.services.chunking_service import ChunkingService
from app.services.embedding_service import EmbeddingService
from app.services.extraction_service import ExtractionService
from app.services.vector_store_service import VectorStoreService

logger = logging.getLogger(__name__)


class RAGIngestionService:
    """
    Ingest one or many financial documents into the local ChromaDB index.
    PostgreSQL remains the source of truth; ChromaDB stores searchable chunks.
    """

    TEXT_EXTENSIONS = {"txt", "md"}
    SPREADSHEET_EXTENSIONS = {"csv", "xlsx", "xls"}
    IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "gif"}
    MAX_FALLBACK_ROWS = 20000

    @staticmethod
    def _safe_json(value: Any) -> Any:
        return json.loads(json.dumps(value, ensure_ascii=False, default=str))

    @staticmethod
    def _file_type(document: Document) -> str:
        return (
            str(document.file_type or Path(document.filename or "").suffix)
            .lower()
            .lstrip(".")
        )

    @staticmethod
    def _extract_spreadsheet_fallback(file_path: Path, file_type: str) -> dict[str, Any]:
        """Fallback text extraction for CSV/XLSX when the configured extractor only profiles them."""
        lines: list[str] = []
        if file_type == "csv":
            last_error = None
            for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
                try:
                    with file_path.open("r", encoding=encoding, newline="") as handle:
                        reader = csv.reader(handle)
                        for row_index, row in enumerate(reader):
                            if row_index >= RAGIngestionService.MAX_FALLBACK_ROWS:
                                lines.append("[Truncated: row limit reached]")
                                break
                            values = [str(value).strip() for value in row]
                            if any(values):
                                lines.append(" | ".join(values))
                    return {
                        "type": "csv",
                        "method": "csv_fallback",
                        "text": "\n".join(lines),
                        "row_count": len(lines),
                    }
                except UnicodeDecodeError as exc:
                    last_error = exc
            raise ValueError(f"Unable to decode CSV file: {last_error}")

        if file_type == "xlsx":
            try:
                from openpyxl import load_workbook
            except ImportError as exc:
                raise RuntimeError("XLSX extraction requires openpyxl: pip install openpyxl") from exc
            workbook = load_workbook(file_path, read_only=True, data_only=True)
            try:
                for sheet in workbook.worksheets:
                    lines.append(f"Sheet: {sheet.title}")
                    for row_index, row in enumerate(sheet.iter_rows(values_only=True)):
                        if row_index >= RAGIngestionService.MAX_FALLBACK_ROWS:
                            lines.append("[Truncated: row limit reached]")
                            break
                        values = ["" if value is None else str(value) for value in row]
                        if any(value.strip() for value in values):
                            lines.append(" | ".join(values))
            finally:
                workbook.close()
            return {
                "type": "xlsx",
                "method": "xlsx_fallback",
                "text": "\n".join(lines),
                "sheet_count": len(lines),
            }

        if file_type == "xls":
            try:
                import xlrd
            except ImportError as exc:
                raise RuntimeError("Legacy XLS extraction requires xlrd: pip install xlrd") from exc
            workbook = xlrd.open_workbook(str(file_path), on_demand=True)
            try:
                for sheet in workbook.sheets():
                    lines.append(f"Sheet: {sheet.name}")
                    for row_index in range(min(sheet.nrows, RAGIngestionService.MAX_FALLBACK_ROWS)):
                        values = [str(value).strip() for value in sheet.row_values(row_index)]
                        if any(values):
                            lines.append(" | ".join(values))
            finally:
                workbook.release_resources()
            return {
                "type": "xls",
                "method": "xls_fallback",
                "text": "\n".join(lines),
            }

        raise ValueError(f"No spreadsheet fallback is available for: {file_type}")

    @staticmethod
    def _normalise_extraction_result(
        result: dict[str, Any],
        file_type: str,
    ) -> tuple[str, list[dict[str, Any]]]:
        """
        Convert extractor variants into searchable text.
        Returns (combined_text, page_records).
        """
        text_value = result.get("text") or result.get("extracted_text") or ""
        pages = result.get("pages") or result.get("page_texts") or []
        normalised_pages: list[dict[str, Any]] = []

        if isinstance(pages, list):
            for index, page in enumerate(pages, start=1):
                if isinstance(page, dict):
                    page_text = str(
                        page.get("text")
                        or page.get("content")
                        or page.get("extracted_text")
                        or ""
                    ).strip()
                    page_number = page.get("page") or page.get("page_number") or index
                else:
                    page_text = str(page or "").strip()
                    page_number = index
                if page_text:
                    normalised_pages.append({
                        "page": int(page_number),
                        "text": page_text,
                    })

        if not str(text_value).strip() and normalised_pages:
            text_value = "\n\n".join(
                f"[Page {page['page']}]\n{page['text']}"
                for page in normalised_pages
            )

        if not str(text_value).strip():
            for key in ("sheets", "tables", "rows", "data"):
                value = result.get(key)
                if value:
                    text_value = json.dumps(value, ensure_ascii=False, default=str)
                    break

        return str(text_value or "").strip(), normalised_pages

    @classmethod
    def _extract_if_needed(cls, document: Document) -> dict[str, Any]:
        existing_text = str(document.extracted_text or "").strip()
        if existing_text:
            return {
                "text": existing_text,
                "method": document.extraction_method or "existing_extracted_text",
                "page_count": document.page_count,
                "ocr_confidence": document.ocr_confidence,
                "metadata": document.extraction_metadata or {},
                "pages": [],
                "already_extracted": True,
            }

        raw_path = Path(document.storage_path or "")
        file_path = raw_path.resolve()
        if not file_path.is_file():
            raise ValueError(f"Stored source file is missing for document {document.id}.")

        file_type = cls._file_type(document)
        if file_type not in (
            ExtractionService.SUPPORTED_TYPES
            | cls.TEXT_EXTENSIONS
        ):
            raise ValueError(f"Unsupported document type for RAG: {file_type}")

        return {
            "needs_extraction": True,
            "file_path": str(file_path),
            "file_type": file_type,
        }

    @classmethod
    def _run_extraction(cls, document: Document, db: Session) -> dict[str, Any]:
        state = cls._extract_if_needed(document)
        if not state.get("needs_extraction"):
            return state

        document.extraction_status = "processing"
        document.status = "processing"
        document.extraction_error = None
        db.commit()
        db.refresh(document)

        try:
            file_type = state["file_type"]
            if file_type in cls.TEXT_EXTENSIONS:
                extracted = Path(state["file_path"]).read_text(encoding="utf-8", errors="replace")
                result = {
                    "type": file_type,
                    "method": "plain_text",
                    "text": extracted,
                }
            else:
                result = ExtractionService.extract(
                    file_path=state["file_path"],
                    file_type=file_type,
                )
                if not isinstance(result, dict):
                    raise ValueError("ExtractionService returned an invalid result.")

                # The current ExtractionService may return PDF page records without
                # a top-level text field, or spreadsheet profiling without text.
                # Flatten pages and provide a direct tabular fallback where needed.
                extracted_text, page_records = cls._normalise_extraction_result(result, file_type)
                if not extracted_text and file_type in cls.SPREADSHEET_EXTENSIONS:
                    result = cls._extract_spreadsheet_fallback(
                        Path(state["file_path"]),
                        file_type,
                    )
                elif not extracted_text and file_type in cls.IMAGE_EXTENSIONS:
                    raise ValueError(
                        "OCR returned no readable text for this image. "
                        "Please verify image clarity or request human review."
                    )

            extracted_text, page_records = cls._normalise_extraction_result(result, file_type)
            if not extracted_text:
                raise ValueError(
                    "No searchable text was extracted. The file may be unreadable, "
                    "image-only without successful OCR, empty, or unsupported."
                )

            document.extracted_text = extracted_text
            document.extraction_status = "completed"
            document.extraction_method = str(result.get("method") or "extraction_service")
            document.page_count = (
                result.get("page_count")
                or len(page_records)
                or document.page_count
            )

            confidence = result.get("confidence", result.get("ocr_confidence"))
            if confidence is not None:
                try:
                    document.ocr_confidence = float(confidence)
                except (TypeError, ValueError):
                    document.ocr_confidence = None

            metadata = {
                key: value
                for key, value in result.items()
                if key not in {"text", "extracted_text"}
            }
            metadata["rag_page_records"] = page_records
            document.extraction_metadata = cls._safe_json(metadata)
            document.extraction_error = None
            document.extracted_at = datetime.utcnow()
            document.status = "processed"
            db.commit()
            db.refresh(document)

            return {
                "text": extracted_text,
                "method": document.extraction_method,
                "page_count": document.page_count,
                "ocr_confidence": document.ocr_confidence,
                "metadata": document.extraction_metadata or {},
                "pages": page_records,
                "already_extracted": False,
            }

        except Exception as exc:
            db.rollback()
            failed_document = (
                db.query(Document)
                .filter(Document.id == document.id)
                .first()
            )
            if failed_document is not None:
                failed_document.extraction_status = "failed"
                failed_document.status = "failed"
                failed_document.extraction_error = str(exc)[:4000]
                db.commit()
            logger.exception("Extraction failed for document_id=%s", document.id)
            raise ValueError(
                f"Extraction failed for '{document.filename}': {exc}"
            ) from exc

    @classmethod
    def _build_chunks(
        cls,
        document: Document,
        extraction: dict[str, Any],
    ) -> list[dict[str, Any]]:
        pages = extraction.get("pages") or []
        if pages:
            chunks = ChunkingService.chunk_pdf_pages(
                pages=pages,
                document_id=document.id,
                filename=document.filename,
            )
        else:
            chunks = ChunkingService.chunk_document(document=document)

        for index, chunk in enumerate(chunks):
            chunk["document_id"] = int(document.id)
            chunk["investigation_id"] = int(document.investigation_id)
            chunk["filename"] = str(document.filename or "")
            chunk["chunk_index"] = int(chunk.get("chunk_index", index))
            if chunk.get("page_number") is None:
                chunk["page_number"] = -1
        return chunks

    @classmethod
    def ingest_document(cls, db: Session, document_id: int) -> dict[str, Any]:
        document = db.query(Document).filter(Document.id == document_id).first()
        if document is None:
            raise ValueError(f"Document {document_id} not found.")

        extraction = cls._run_extraction(document, db)
        text_value = str(extraction.get("text") or "").strip()
        if not text_value:
            raise ValueError(f"No searchable text available for document {document_id}.")

        chunks = cls._build_chunks(document, extraction)
        if not chunks:
            raise ValueError(f"No chunks generated for document {document_id}.")

        embedded_chunks = EmbeddingService.embed_chunks(chunks)
        if not embedded_chunks:
            raise ValueError(f"No embeddings generated for document {document_id}.")

        # Chroma uses deterministic document_{id}_chunk_{index} IDs.
        # Upsert new chunks first; only remove old chunks after a successful write.
        vector_result = VectorStoreService.add_chunks(embedded_chunks)
        if not isinstance(vector_result, dict) or int(vector_result.get("added", 0)) <= 0:
            raise ValueError(f"Vector store did not add chunks for document {document_id}.")

        document.status = "processed"
        document.extraction_status = "completed"
        document.extraction_error = None
        db.commit()
        db.refresh(document)

        return {
            "document_id": document.id,
            "filename": document.filename,
            "investigation_id": document.investigation_id,
            "extraction_status": document.extraction_status,
            "extraction_method": document.extraction_method,
            "character_count": len(text_value),
            "chunk_count": len(chunks),
            "vector_result": vector_result,
            "embedding": EmbeddingService.model_info(),
            "vector_store": VectorStoreService.info(),
        }

    @classmethod
    def ingest_documents(
        cls,
        db: Session,
        document_ids: list[int],
        investigation_id: int | None = None,
    ) -> dict[str, Any]:
        unique_ids = list(dict.fromkeys(int(value) for value in document_ids if value is not None))
        if not unique_ids:
            raise ValueError("At least one document_id is required.")

        query = db.query(Document).filter(Document.id.in_(unique_ids))
        if investigation_id is not None:
            query = query.filter(Document.investigation_id == investigation_id)
        documents = query.order_by(Document.id.asc()).all()

        if len(documents) != len(unique_ids):
            found_ids = {int(document.id) for document in documents}
            missing_ids = sorted(set(unique_ids) - found_ids)
            raise ValueError(f"Documents not found in the requested investigation: {missing_ids}")

        results: list[dict[str, Any]] = []
        total_chunks = 0
        indexed_count = 0
        for document in documents:
            document_id = int(document.id)
            try:
                result = cls.ingest_document(db, document_id)
                indexed_count += 1
                total_chunks += int(result.get("chunk_count", 0))
                results.append({
                    "document_id": document_id,
                    "filename": document.filename,
                    "status": "indexed",
                    "chunk_count": result.get("chunk_count", 0),
                    "extraction_status": result.get("extraction_status"),
                })
            except Exception as exc:
                logger.exception("Batch ingestion failed for document_id=%s", document_id)
                results.append({
                    "document_id": document_id,
                    "filename": document.filename,
                    "status": "failed",
                    "reason": str(exc),
                })

        return {
            "requested_count": len(unique_ids),
            "indexed_count": indexed_count,
            "failed_count": len(unique_ids) - indexed_count,
            "total_chunks": total_chunks,
            "documents": results,
            "vector_store": VectorStoreService.info(),
        }

    @classmethod
    def ingest_investigation(cls, db: Session, investigation_id: int) -> dict[str, Any]:
        document_ids = [
            int(row[0])
            for row in db.query(Document.id)
            .filter(Document.investigation_id == investigation_id)
            .order_by(Document.id.asc())
            .all()
        ]
        if not document_ids:
            raise ValueError(f"No documents found for investigation {investigation_id}.")
        result = cls.ingest_documents(
            db=db,
            document_ids=document_ids,
            investigation_id=investigation_id,
        )
        result["investigation_id"] = investigation_id
        result["document_count"] = len(document_ids)
        result["failed_or_skipped_count"] = result["failed_count"]
        return result
