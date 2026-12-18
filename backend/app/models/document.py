from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    BigInteger,
    Integer,
    Float,
    String,
    Text,
    JSON,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.postgres import Base


class Document(Base):
    """
    Uploaded source document for one financial investigation.

    Extraction metadata is stored separately from extracted_text so that
    unreadable files/pages can be flagged for human review without losing
    the original document or its extracted content.
    """

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    investigation_id: Mapped[int] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    filename: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
    )

    file_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    mime_type: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    file_size: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    storage_path: Mapped[str] = mapped_column(
        String(1000),
        nullable=False,
    )

    sha256_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
    )

    # Upload / processing lifecycle:
    # uploaded, processing, processed, partial, failed, unreadable
    status: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="uploaded",
        index=True,
    )

    extracted_text: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # Extraction and OCR quality metadata.
    extraction_status: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="pending",
        index=True,
    )

    extraction_method: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    ocr_confidence: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    unreadable_pages: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    page_count: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    extraction_error: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    extraction_metadata: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
    )

    extracted_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        index=True,
    )

    def __repr__(self) -> str:
        return (
            f"<Document(id={self.id}, "
            f"investigation_id={self.investigation_id}, "
            f"filename={self.filename!r}, "
            f"status={self.status!r}, "
            f"extraction_status={self.extraction_status!r})>"
        )
