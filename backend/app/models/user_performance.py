
from sqlalchemy import Column,Integer,Float,String,Boolean,DateTime,ForeignKey,UniqueConstraint
from sqlalchemy.sql import func
from app.database.postgres import Base

class UserPerformance(Base):
    __tablename__ = "user_performance"

    __table_args__ = (
        UniqueConstraint("user_id",name="uq_user_performance_user_id"),
    )

    id = Column(Integer,primary_key=True,index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id",ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    public_display_name = Column(String(100),nullable=True)
    is_public = Column(Boolean,default=True,nullable=False)

    total_uploads = Column(Integer,default=0,nullable=False)
    valid_documents = Column(Integer,default=0,nullable=False)

    upload_score = Column(Float,default=0.0,nullable=False)
    extraction_score = Column(Float,default=0.0,nullable=False)
    evidence_score = Column(Float,default=0.0,nullable=False)
    verification_score = Column(Float,default=0.0,nullable=False)
    risk_management_score = Column(Float,default=0.0,nullable=False)

    overall_score = Column(Float,default=0.0,nullable=False)

    category = Column(
        String(20),
        default="PROVISIONAL",
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
