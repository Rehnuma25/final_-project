from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.user_performance import UserPerformance


class PerformanceService:

    CHAT_MIN_DOCUMENTS = 5
    UPLOAD_TARGET = 20

    WEIGHTS = {
        "upload": 0.10,
        "extraction": 0.20,
        "evidence": 0.30,
        "verification": 0.25,
        "risk_management": 0.15,
    }

    @staticmethod
    def _score(value):
        try:
            value = float(value)
        except (TypeError,ValueError):
            return 0.0

        return round(max(0.0,min(100.0,value)),2)

    @classmethod
    def get_category(cls,score,valid_documents):

        if valid_documents < cls.CHAT_MIN_DOCUMENTS:
            return "PROVISIONAL"

        if score >= 85:
            return "A"

        if score >= 70:
            return "B"

        return "C"

    @classmethod
    def calculate_score(
        cls,
        total_uploads,
        valid_documents,
        extraction_score,
        evidence_score,
        verification_score,
        risk_management_score
    ):

        total_uploads = max(0,int(total_uploads or 0))
        valid_documents = max(0,int(valid_documents or 0))

        # Upload activity score: capped at 20 valid documents.
        upload_score = min(
            100.0,
            (min(valid_documents,cls.UPLOAD_TARGET)
             / cls.UPLOAD_TARGET) * 100.0
        )

        extraction_score = cls._score(extraction_score)
        evidence_score = cls._score(evidence_score)
        verification_score = cls._score(verification_score)
        risk_management_score = cls._score(risk_management_score)

        overall_score = (
            upload_score * cls.WEIGHTS["upload"]
            + extraction_score * cls.WEIGHTS["extraction"]
            + evidence_score * cls.WEIGHTS["evidence"]
            + verification_score * cls.WEIGHTS["verification"]
            + risk_management_score * cls.WEIGHTS["risk_management"]
        )

        overall_score = round(overall_score,2)

        category = cls.get_category(
            overall_score,
            valid_documents
        )

        return {
            "total_uploads": total_uploads,
            "valid_documents": valid_documents,
            "upload_score": round(upload_score,2),
            "extraction_score": extraction_score,
            "evidence_score": evidence_score,
            "verification_score": verification_score,
            "risk_management_score": risk_management_score,
            "overall_score": overall_score,
            "category": category,
        }

    @classmethod
    def update_user_performance(
        cls,
        db: Session,
        user_id: int,
        total_uploads: int,
        valid_documents: int,
        extraction_score: float,
        evidence_score: float,
        verification_score: float,
        risk_management_score: float,
    ):

        calculated = cls.calculate_score(
            total_uploads=total_uploads,
            valid_documents=valid_documents,
            extraction_score=extraction_score,
            evidence_score=evidence_score,
            verification_score=verification_score,
            risk_management_score=risk_management_score,
        )

        performance = (
            db.query(UserPerformance)
            .filter(UserPerformance.user_id == user_id)
            .first()
        )

        if performance is None:
            performance = UserPerformance(user_id=user_id)
            db.add(performance)

        for field,value in calculated.items():
            setattr(performance,field,value)

        db.commit()
        db.refresh(performance)

        return performance

    @staticmethod
    def get_public_leaderboard(db: Session,limit: int = 10):

        return (
            db.query(UserPerformance)
            .filter(
                UserPerformance.is_public.is_(True),
                UserPerformance.category.in_(["A","B","C"])
            )
            .order_by(
                desc(UserPerformance.overall_score),
                desc(UserPerformance.valid_documents),
                UserPerformance.user_id.asc()
            )
            .limit(limit)
            .all()
        )