"""SQLAlchemy model for investigation chat sessions.

This update intentionally preserves the existing database table and column
names. It does not require a database migration.
"""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.postgres import Base


class Chat(Base):
    __tablename__ = "chats"
    __table_args__ = (
        Index("ix_chats_user_investigation", "user_id", "investigation_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    investigation_id: Mapped[int | None] = mapped_column(
        ForeignKey("investigations.id"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(
        String(255), nullable=False, default="New Investigation Chat"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=datetime.utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Keep these relationships view-only because messages and attachments are
    # created/updated by their own service/model workflows.
    investigation = relationship(
        "Investigation",
        foreign_keys=[investigation_id],
        viewonly=True,
    )
    messages = relationship(
        "ChatMessage",
        primaryjoin="Chat.id == ChatMessage.chat_id",
        foreign_keys="ChatMessage.chat_id",
        order_by="ChatMessage.created_at",
        viewonly=True,
    )
    attachments = relationship(
        "ChatAttachment",
        primaryjoin="Chat.id == ChatAttachment.chat_id",
        foreign_keys="ChatAttachment.chat_id",
        viewonly=True,
    )

    def __repr__(self) -> str:
        return (
            f"<Chat(id={self.id}, user_id={self.user_id}, "
            f"investigation_id={self.investigation_id}, title={self.title!r})>"
        )
