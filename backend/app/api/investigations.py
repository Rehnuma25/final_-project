from __future__ import annotations

import logging
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.postgres import get_db
from app.models.document import Document
from app.models.investigation import Investigation
from app.models.user import User
from app.api.auth import get_current_user

from app.services.archive_service import ArchiveService
from app.services.document_service import DocumentService
from app.services.evidence_service import EvidenceService
from app.services.investigation_analysis_service import (
    InvestigationAnalysisService,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/investigations", tags=["Investigations"])

SUPPORTED_TYPES = {
    "pdf", "docx", "txt", "csv", "xlsx", "xls",
    "jpg", "jpeg", "png", "gif",
}
ARCHIVE_TYPE = "zip"
UPLOAD_CHUNK_SIZE = 1024 * 1024


class CreateInvestigationRequest(BaseModel):
    title: str = Field(min_length=1, max_length=250)


def _role(user: User) -> str:
    return str(getattr(user, "role", "")).strip().lower()


def get_investigation_or_404(
    db: Session,
    investigation_id: int,
    current_user: User,
) -> Investigation:
    """Return an investigation only when the current user may access it.

    Admins may view all investigations. Other roles may view only
    investigations they created. This rule is enforced by the API, not UI.
    """
    query = db.query(Investigation).filter(
        Investigation.id == investigation_id
    )
    if _role(current_user) != "admin":
        query = query.filter(Investigation.created_by == current_user.id)

    investigation = query.first()
    if investigation is None:
        # Do not disclose whether another user's investigation exists.
        raise HTTPException(
            status_code=404,
            detail="Investigation not found or access denied.",
        )
    return investigation


def _document_summary(document: Document) -> dict:
    extraction_status = getattr(document, "extraction_status", None)
    status_value = str(
        extraction_status or getattr(document, "status", "unknown")
    ).lower()
    unreadable_pages = getattr(document, "unreadable_pages", None) or []
    ocr_confidence = getattr(document, "ocr_confidence", None)
    needs_review = (
        status_value in {"failed", "unreadable", "partial"}
        or bool(unreadable_pages)
        or (ocr_confidence is not None and float(ocr_confidence) < 60)
    )
    return {
        "document_id": document.id,
        "filename": document.filename,
        "file_type": document.file_type,
        "status": getattr(document, "status", None),
        "extraction_status": extraction_status,
        "extraction_method": getattr(document, "extraction_method", None),
        "ocr_confidence": ocr_confidence,
        "unreadable_pages": unreadable_pages,
        "page_count": getattr(document, "page_count", None),
        "human_review_required": needs_review,
    }


@router.post("", status_code=201)
def create_investigation(
    payload: CreateInvestigationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(
            status_code=422,
            detail="Investigation title cannot be empty.",
        )

    investigation = Investigation(
        title=title,
        status="created",
        created_by=current_user.id,
    )
    try:
        db.add(investigation)
        db.commit()
        db.refresh(investigation)
    except Exception as exc:
        db.rollback()
        logger.exception("Failed to create investigation: %s", exc)
        raise HTTPException(
            status_code=500,
            detail="Failed to create investigation. Check backend logs.",
        ) from exc

    return {
        "id": investigation.id,
        "title": investigation.title,
        "status": investigation.status,
        "created_at": investigation.created_at,
        "documents": 0,
    }


@router.get("")
def list_investigations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(
            Investigation,
            func.count(Document.id).label("document_count"),
        )
        .outerjoin(
            Document,
            Document.investigation_id == Investigation.id,
        )
    )
    if _role(current_user) != "admin":
        query = query.filter(Investigation.created_by == current_user.id)

    rows = (
        query.group_by(Investigation.id)
        .order_by(Investigation.id.desc())
        .all()
    )
    items = [
        {
            "id": investigation.id,
            "title": investigation.title,
            "status": investigation.status,
            "created_at": investigation.created_at,
            "documents": int(document_count or 0),
        }
        for investigation, document_count in rows
    ]
    return {"investigations": items, "total": len(items)}


@router.get("/{investigation_id}")
def get_investigation_details(
    investigation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    investigation = get_investigation_or_404(
        db=db,
        investigation_id=investigation_id,
        current_user=current_user,
    )
    documents = (
        db.query(Document)
        .filter(Document.investigation_id == investigation_id)
        .order_by(Document.id.desc())
        .all()
    )
    summaries = [_document_summary(document) for document in documents]
    return {
        "id": investigation.id,
        "title": investigation.title,
        "status": investigation.status,
        "created_at": investigation.created_at,
        "documents": summaries,
        "document_count": len(summaries),
        "human_review_required": any(
            item["human_review_required"] for item in summaries
        ),
    }


@router.post("/{investigation_id}/documents")
async def upload_documents(
    investigation_id: int,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload one or many supported files to an authorized investigation.

    Repeated calls append documents to the same investigation, allowing
    multiple upload batches to be used together by the chat/RAG workflow.
    ZIP archives are expanded by ArchiveService and supported files inside
    are registered individually through DocumentService.
    """
    get_investigation_or_404(db, investigation_id, current_user)
    if not files:
        raise HTTPException(
            status_code=400,
            detail="Please select at least one file.",
        )

    upload_root = Path("storage") / "uploads" / str(investigation_id)
    try:
        upload_root.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        logger.exception("Could not create upload directory: %s", exc)
        raise HTTPException(
            status_code=500,
            detail="Could not create upload directory.",
        ) from exc

    results: list[dict] = []
    for upload_file in files:
        try:
            if not upload_file.filename:
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded file has no filename.",
                )

            original_name = Path(upload_file.filename).name
            extension = Path(original_name).suffix.lower()
            if not original_name or not extension:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid filename or file extension.",
                )

            file_type = extension.lstrip(".")
            if file_type != ARCHIVE_TYPE and file_type not in SUPPORTED_TYPES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported file type: {extension}",
                )

            unique_name = f"{uuid4().hex}_{original_name}"
            saved_path = upload_root / unique_name
            with saved_path.open("wb") as output:
                while True:
                    chunk = await upload_file.read(UPLOAD_CHUNK_SIZE)
                    if not chunk:
                        break
                    output.write(chunk)

            if file_type == ARCHIVE_TYPE:
                extraction_directory = (
                    upload_root / f"extracted_{uuid4().hex}"
                )
                extraction_directory.mkdir(parents=True, exist_ok=True)
                extracted_files = ArchiveService.extract_zip(
                    zip_path=str(saved_path),
                    output_directory=str(extraction_directory),
                )

                zip_items = []
                for extracted_file in extracted_files:
                    extracted_path = Path(extracted_file)
                    if not extracted_path.is_file():
                        continue
                    extracted_type = extracted_path.suffix.lower().lstrip(".")
                    if extracted_type not in SUPPORTED_TYPES:
                        continue

                    document = await DocumentService.process_file_path(
                        db=db,
                        investigation_id=investigation_id,
                        file_path=str(extracted_path),
                        filename=extracted_path.name,
                        file_type=extracted_type,
                    )
                    zip_items.append(_document_summary(document))

                results.append({
                    "filename": original_name,
                    "type": "zip",
                    "status": "extracted",
                    "file_count": len(zip_items),
                    "files": zip_items,
                })
                continue

            document = await DocumentService.process_file_path(
                db=db,
                investigation_id=investigation_id,
                file_path=str(saved_path),
                filename=original_name,
                file_type=file_type,
            )
            results.append(_document_summary(document))

        except HTTPException:
            db.rollback()
            raise
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            db.rollback()
            logger.exception(
                "Document upload failed: investigation_id=%s filename=%s error=%s",
                investigation_id,
                getattr(upload_file, "filename", None),
                exc,
            )
            raise HTTPException(
                status_code=500,
                detail=(
                    "Failed to process uploaded file. "
                    "Check the backend terminal for details."
                ),
            ) from exc
        finally:
            await upload_file.close()

    uploaded_count = sum(
        len(item.get("files", [])) if item.get("type") == "zip" else 1
        for item in results
    )
    review_count = sum(
        1
        for item in results
        for doc in (item.get("files", []) if item.get("type") == "zip" else [item])
        if doc.get("human_review_required")
    )
    return {
        "investigation_id": investigation_id,
        "uploaded_count": uploaded_count,
        "human_review_required_count": review_count,
        "documents": results,
        "message": (
            "Documents uploaded. Some documents need human review."
            if review_count
            else "Documents uploaded successfully."
        ),
    }


@router.get("/{investigation_id}/analyze")
def analyze_investigation(
    investigation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_investigation_or_404(db, investigation_id, current_user)
    try:
        evidence_package = EvidenceService.prepare_investigation(
            db=db,
            investigation_id=investigation_id,
        )
        evidence_documents = evidence_package.get("evidence", [])
        if not evidence_documents:
            return {
                "investigation_id": investigation_id,
                "status": "human_review_required",
                "answer": None,
                "message": "No readable evidence was found. Human review is required.",
                "human_review_required": True,
            }
        return InvestigationAnalysisService.analyze(
            investigation_id=investigation_id,
            evidence_documents=evidence_documents,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Investigation analysis failed: investigation_id=%s error=%s",
            investigation_id,
            exc,
        )
        raise HTTPException(
            status_code=500,
            detail="Investigation analysis failed. Check backend logs.",
        ) from exc


@router.get("/{investigation_id}/evidence")
def prepare_investigation_evidence(
    investigation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_investigation_or_404(db, investigation_id, current_user)
    try:
        return EvidenceService.prepare_investigation(
            db=db,
            investigation_id=investigation_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Evidence preparation failed: investigation_id=%s error=%s",
            investigation_id,
            exc,
        )
        raise HTTPException(
            status_code=500,
            detail="Could not prepare investigation evidence. Check backend logs.",
        ) from exc
