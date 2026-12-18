from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.postgres import Base


class Investigation(Base):
    """A document-analysis workspace owned by a user.

    The existing database columns are intentionally preserved. The
    relationships below are read-only ORM relationships and do not require
    additional database columns or a schema migration.
    """

    __tablename__ = "investigations"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="created",
        index=True,
    )

    created_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    summary: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    # Documents uploaded in separate batches remain associated with the
    # same investigation. Document ownership is enforced by API queries.
    documents = relationship(
        "Document",
        primaryjoin="Investigation.id == Document.investigation_id",
        foreign_keys="Document.investigation_id",
        viewonly=True,
        lazy="select",
    )

    # Chats created for this investigation. Chat can be used for
    # single-document questions, multi-document questions and comparisons.
    chats = relationship(
        "Chat",
        primaryjoin="Investigation.id == Chat.investigation_id",
        foreign_keys="Chat.investigation_id",
        viewonly=True,
        lazy="select",
    )

    # Human-review records generated when extraction or analysis needs
    # human verification. The notification model owns the actual records.
    human_review_notifications = relationship(
        "HumanReviewNotification",
        primaryjoin=(
            "Investigation.id == "
            "HumanReviewNotification.investigation_id"
        ),
        foreign_keys="HumanReviewNotification.investigation_id",
        viewonly=True,
        lazy="select",
    )

    def __repr__(self) -> str:
        return (
            f"<Investigation(id={self.id}, "
            f"title={self.title!r}, status={self.status!r})>"
        )
