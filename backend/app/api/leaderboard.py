
from fastapi import APIRouter,Depends,Query
from sqlalchemy.orm import Session
from sqlalchemy import func,desc

from app.database.postgres import get_db
from app.models.user_performance import UserPerformance

from app.schemas.user_performance import (
    LeaderboardItem,
    LeaderboardResponse
)

router = APIRouter(
    prefix="/leaderboard",
    tags=["User Performance Leaderboard"]
)


@router.get(
    "/",
    response_model=LeaderboardResponse
)
def get_public_leaderboard(
    limit: int = Query(default=10,ge=1,le=50),
    db: Session = Depends(get_db)
):

    base_query = (
        db.query(UserPerformance)
        .filter(
            UserPerformance.is_public.is_(True),
            UserPerformance.public_display_name.isnot(None),
            UserPerformance.category.in_(["A","B","C"])
        )
    )

    total_users = base_query.with_entities(
        func.count(UserPerformance.id)
    ).scalar() or 0

    users = (
        base_query
        .order_by(
            desc(UserPerformance.overall_score),
            desc(UserPerformance.valid_documents),
            UserPerformance.user_id.asc()
        )
        .limit(limit)
        .all()
    )

    leaderboard = []

    for rank,user in enumerate(users,start=1):

        leaderboard.append(
            LeaderboardItem(
                rank=rank,
                public_display_name=user.public_display_name,
                overall_score=user.overall_score,
                category=user.category,
                valid_documents=user.valid_documents
            )
        )

    return LeaderboardResponse(
        total_ranked_users=total_users,
        leaderboard=leaderboard
    )
