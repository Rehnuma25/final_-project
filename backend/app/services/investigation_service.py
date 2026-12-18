from typing import Optional

from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.investigation import Investigation


class InvestigationService:
    # CREATE INVESTIGATION ===============================

    @staticmethod
    def create(
        db: Session,
        title: str,
        manager_id: int,
    ) -> Investigation:

        investigation = Investigation(
            title=title,
            status="created",
            created_by=manager_id,
        )

        db.add(investigation)
        db.commit()
        db.refresh(investigation)

        return investigation

    # ============================================================
    # GET DOCUMENTS FOR INVESTIGATION
    # ============================================================

    @staticmethod
    def get_documents_for_investigation(
        db: Session,
        investigation_id: int,
        document_ids: Optional[list[int]] = None,
    ) -> list[Document]:

        # --------------------------------------------------------
        # First: get documents belonging to this investigation
        # --------------------------------------------------------

        query = (
            db.query(Document)
            .filter(
                Document.investigation_id
                == investigation_id
            )
        )

        # --------------------------------------------------------
        # Optional: filter by multiple document IDs
        # --------------------------------------------------------

        if document_ids:

            query = query.filter(
                Document.id.in_(
                    document_ids
                )
            )

        # --------------------------------------------------------
        # Return documents
        # --------------------------------------------------------

        return (
            query
            .order_by(
                Document.id
            )
            .all()
        )