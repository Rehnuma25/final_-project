import logging
import mimetypes
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.services.vector_store_service import VectorStoreService
from app.api.auth import get_current_user
from app.database.postgres import get_db
from app.models.document import Document
from app.models.investigation import Investigation
from app.models.user import User
from app.services.data_engine import DataEngine
from app.services.extraction_service import ExtractionService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["Documents"])

ADMIN_ROLES = {"admin"}


def normalize_role(role: Any) -> str:
    return str(role or "").strip().lower()


def owned_investigation_ids_query(user: User, db: Session):
    query = db.query(Investigation.id)
    if normalize_role(user.role) not in ADMIN_ROLES:
        query = query.filter(Investigation.created_by == user.id)
    return query


def get_user_investigation(
    investigation_id: int,
    user: User,
    db: Session,
) -> Investigation:
    query = db.query(Investigation).filter(
        Investigation.id == investigation_id
    )
    if normalize_role(user.role) not in ADMIN_ROLES:
        query = query.filter(Investigation.created_by == user.id)

    investigation = query.first()
    if investigation is None:
        raise HTTPException(
            status_code=404,
            detail="Investigation not found or access denied.",
        )
    return investigation


def get_accessible_document(
    document_id: int,
    user: User,
    db: Session,
) -> tuple[Document, Investigation]:
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")

    investigation = get_user_investigation(
        investigation_id=document.investigation_id,
        user=user,
        db=db,
    )
    return document, investigation


def _document_payload(
    document: Document,
    investigation: Investigation,
    owner: User | None,
) -> dict[str, Any]:
    return {
        "id": document.id,
        "document_id": document.id,
        "name": document.filename,
        "filename": document.filename,
        "file_type": document.file_type,
        "mime_type": document.mime_type,
        "file_size": document.file_size,
        "sha256": document.sha256_hash,
        "status": document.status,
        "extraction_status": getattr(document, "extraction_status", None),
        "extraction_method": getattr(document, "extraction_method", None),
        "ocr_confidence": getattr(document, "ocr_confidence", None),
        "page_count": getattr(document, "page_count", None),
        "extracted_text_length": len(document.extracted_text or ""),
        "created_at": document.created_at,
        "uploaded_at": document.created_at,
        "uploaded_by": owner.email if owner else None,
        "uploaded_by_id": owner.id if owner else investigation.created_by,
        "owner_role": owner.role if owner else None,
        "investigation_id": investigation.id,
        "investigation": investigation.title,
        "pages": getattr(document, "page_count", None) or 0,
    }


# Both /documents and /documents/ are supported.
# main.py also mounts this router under /api, making
# /api/documents and /api/documents/ available.
@router.get("")
@router.get("/")
def list_my_documents(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    allowed_investigations = owned_investigation_ids_query(user, db)

    rows = (
    db.query(Document, Investigation, User)
    .join(Investigation, Document.investigation_id == Investigation.id)
    .outerjoin(User, Investigation.created_by == User.id)
    .filter(Document.investigation_id.in_(allowed_investigations))
    .order_by(Document.created_at.desc(), Document.id.desc())
    .limit(12)
    .all()
)

    documents = [
        _document_payload(document, investigation, owner)
        for document, investigation, owner in rows
    ]

    return {
        "role": normalize_role(user.role),
        "user_id": user.id,
        "document_count": len(documents),
        "documents": documents,
    }


@router.get("/investigation/{investigation_id}")
def list_documents(
    investigation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    investigation = get_user_investigation(investigation_id, user, db)

    rows = (
        db.query(Document)
        .filter(Document.investigation_id == investigation.id)
        .order_by(Document.created_at.desc(), Document.id.desc())
        .all()
    )
    owner = (
        db.query(User)
        .filter(User.id == investigation.created_by)
        .first()
    )

    documents = [
        _document_payload(document, investigation, owner)
        for document in rows
    ]
    return {
        "investigation_id": investigation.id,
        "document_count": len(documents),
        "documents": documents,
    }


@router.get("/{document_id}/file")
def view_document_file(
    document_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    document, _ = get_accessible_document(document_id, user, db)

    file_path = Path(document.storage_path).resolve()
    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Original uploaded file could not be found.",
        )

    mime_type = (
        document.mime_type
        or mimetypes.guess_type(document.filename)[0]
        or "application/octet-stream"
    )
    return FileResponse(
        path=str(file_path),
        media_type=mime_type,
        filename=Path(document.filename).name,
        content_disposition_type="inline",
    )


@router.get("/{document_id}/inspect")
def inspect_document(
    document_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    document, investigation = get_accessible_document(
        document_id, user, db
    )

    file_path = Path(document.storage_path).resolve()
    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="The stored document file could not be found.",
        )

    file_type = (document.file_type or "").lower().lstrip(".")

    try:
        if file_type == "csv":
            inspection = DataEngine.inspect_csv(str(file_path))
            profile = DataEngine.profile_csv(str(file_path))
            quality = DataEngine.csv_quality(str(file_path))
            return {
                "document_id": document.id,
                "filename": document.filename,
                "file_type": file_type,
                "investigation_id": investigation.id,
                "inspection": inspection,
                "profile": profile,
                "quality": quality,
            }

        if file_type in {"xlsx", "xls"}:
            result = DataEngine.inspect_excel(str(file_path))
            return {
                "document_id": document.id,
                "filename": document.filename,
                "file_type": file_type,
                "investigation_id": investigation.id,
                "inspection": result,
            }

        result = ExtractionService.extract(
            file_path=str(file_path),
            file_type=file_type,
        )
        return {
            "document_id": document.id,
            "filename": document.filename,
            "file_type": file_type,
            "investigation_id": investigation.id,
            "inspection": result,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Document inspection failed: document_id=%s", document_id)
        raise HTTPException(
            status_code=500,
            detail="Document inspection failed. Check backend logs.",
        )


# Add this import at the top of documents.py



@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:

    # 1. Verify document ownership and access
    document, investigation = get_accessible_document(
        document_id=document_id,
        user=user,
        db=db,
    )

    file_path = Path(document.storage_path).resolve()

    # Preserve file if another database record uses the same path
    shared_file_count = (
        db.query(Document)
        .filter(
            Document.storage_path == document.storage_path,
            Document.id != document.id,
        )
        .count()
    )

    # 2. Remove document chunks from ChromaDB
    try:
        VectorStoreService.delete_document(document.id)

    except Exception:
        logger.exception(
            "ChromaDB deletion failed: document_id=%s",
            document_id,
        )
        raise HTTPException(
            status_code=500,
            detail="Could not remove document vectors from ChromaDB.",
        )

    # 3. Delete PostgreSQL record
    try:
        db.delete(document)
        db.commit()

    except Exception:
        db.rollback()
        logger.exception(
            "Database deletion failed: document_id=%s",
            document_id,
        )
        raise HTTPException(
            status_code=500,
            detail="Could not delete document from database.",
        )

    # 4. Delete physical file if it is not shared
    file_deleted = False

    if not shared_file_count and file_path.is_file():
        try:
            file_path.unlink()
            file_deleted = True

        except OSError:
            logger.exception(
                "Physical file deletion failed: document_id=%s",
                document_id,
            )

    logger.info(
        "Document deleted: id=%s, investigation_id=%s",
        document_id,
        investigation.id,
    )

    return {
        "success": True,
        "message": "Document deleted successfully.",
        "document_id": document_id,
        "investigation_id": investigation.id,
        "vectors_deleted": True,
        "file_deleted": file_deleted,
    }
