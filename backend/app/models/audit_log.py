from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    Index,
)

from app.database.postgres import Base


class AuditLog(Base):

    __tablename__ = "audit_logs"

    # Primary Key
    id = Column(
        Integer,
        primary_key=True,
        index=True,
        autoincrement=True,
    )

    # User Information
    user_id = Column(
        Integer,
        nullable=True,
        index=True,
    )

    username = Column(
        String(150),
        nullable=False,
        index=True,
    )

    display_name = Column(
        String(100),
        nullable=False,
    )

    # Role: admin, manager, manager2
    role = Column(
        String(30),
        nullable=False,
        index=True,
    )

    # Activity Information
    module = Column(
        String(100),
        nullable=False,
        index=True,
    )

    action = Column(
        String(150),
        nullable=False,
    )

    details = Column(
        Text,
        nullable=True,
    )

    # SUCCESS / FAILED
    status = Column(
        String(30),
        nullable=False,
        default="SUCCESS",
    )

    # Activity Timestamp
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )

    # Database Indexes
    __table_args__ = (
        Index(
            "ix_audit_logs_role_created",
            "role",
            "created_at",
        ),
    )
