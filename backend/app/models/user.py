from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.postgres import Base


class User(Base):

    __tablename__ = "users"

    __table_args__ = (
        CheckConstraint(
            "role IN ('manager', 'manager2', 'admin', 'employee')",
            name="ck_users_role",
        ),
        CheckConstraint(
            "requested_role IN ('manager', 'manager2', 'admin', 'employee')",
            name="ck_users_requested_role",
        ),
        CheckConstraint(
            "approval_status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_users_approval_status",
        ),
    )

    # PRIMARY KEY

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    # USER INFORMATION

    full_name: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
        default="",
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False,
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    # ROLE MANAGEMENT

    role: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="manager",
    )

    requested_role: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="manager",
    )

    # REGISTRATION APPROVAL MANAGEMENT

    approval_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="PENDING",
        server_default="PENDING",
    )

    approved_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"),
        nullable=True,
    )

    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )

    # DAILY RANKING VISIBILITY

    ranking_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )

    ranking_display_name: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    # MANAGER-ASSIGNED RANK (None = Auto)

    manual_rank: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    # CREATED DATE

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )