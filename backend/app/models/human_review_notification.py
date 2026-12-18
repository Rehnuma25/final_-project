
from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    JSON,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.postgres import Base


class HumanReviewNotification(Base):
    __tablename__ = "human_review_notifications"

    # Notification ID
    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    # Related investigation
    investigation_id: Mapped[int] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Related chat (optional)
    chat_id: Mapped[int | None] = mapped_column(
        ForeignKey("chats.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Related document (optional)
    document_id: Mapped[int | None] = mapped_column(
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # User who triggered the review
    requested_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Reviewer assigned to handle this notification
    assigned_to: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Review information
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    # Examples:
    # extraction_failed
    # unreadable_document
    # insufficient_evidence
    # conflicting_evidence
    # answer_not_found
    reason_code: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        index=True,
    )

    # low, medium, high, critical
    priority: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default="medium",
        index=True,
    )

    # pending, in_review, resolved, dismissed
    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default="pending",
        index=True,
    )

    # Additional evidence and analysis information
    details: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
    )

    # Human reviewer feedback
    resolution_note: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    reviewed_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        index=True,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    def __repr__(self):
        return (
            f"<HumanReviewNotification("
            f"id={self.id}, "
            f"investigation_id={self.investigation_id}, "
            f"reason_code={self.reason_code!r}, "
            f"status={self.status!r})>"
        )
