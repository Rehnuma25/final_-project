
from datetime import date, datetime

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Float,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.postgres import Base


class DailyPerformance(Base):

    __tablename__ = "daily_performance"

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "activity_date",
            name="uq_daily_performance_user_date",
        ),
    )

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    activity_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
        index=True,
    )

    document_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    chat_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    daily_score: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    def __repr__(self):
        return (
            f"<DailyPerformance("
            f"user_id={self.user_id}, "
            f"date={self.activity_date}, "
            f"score={self.daily_score})>"
        )
