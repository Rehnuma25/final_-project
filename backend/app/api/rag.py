
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.postgres import get_db
from app.api.auth import get_current_user
from app.models.document import Document
from app.models.investigation import Investigation
from app.models.user import User
from app.services.rag_ingestion_service import RAGIngestionService


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/rag",
    tags=["RAG"],
)


def get_accessible_investigation(
    investigation_id: int,
    user: User,
    db: Session,
) -> Investigation:

    query = db.query(Investigation).filter(
        Investigation.id == investigation_id
    )

    if str(user.role or "").strip().lower() != "admin":
        query = query.filter(
            Investigation.created_by == user.id
        )

    investigation = query.first()

    if investigation is None:
        raise HTTPException(
            status_code=404,
            detail="Investigation not found or access denied.",
        )

    return investigation


# ============================================================
# INDEX ONE DOCUMENT
# ============================================================

@router.post("/documents/{document_id}/index")
def index_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):

    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    get_accessible_investigation(
        investigation_id=document.investigation_id,
        user=current_user,
        db=db,
    )

    try:
        return RAGIngestionService.ingest_document(
            db=db,
            document_id=document.id,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        logger.exception(
            "RAG indexing failed for document_id=%s",
            document_id,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to index document. Check backend logs.",
        )


# ============================================================
# INDEX ALL DOCUMENTS IN AN INVESTIGATION
# ============================================================

@router.post("/investigations/{investigation_id}/index")
def index_investigation(
    investigation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):

    investigation = get_accessible_investigation(
        investigation_id=investigation_id,
        user=current_user,
        db=db,
    )

    try:
        return RAGIngestionService.ingest_investigation(
            db=db,
            investigation_id=investigation.id,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        logger.exception(
            "RAG indexing failed for investigation_id=%s",
            investigation_id,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to index investigation. Check backend logs.",
        )
