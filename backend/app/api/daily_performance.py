
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.postgres import get_db

from app.schemas.daily_performance import (DailyLeaderboardResponse,MyDailyPerformanceResponse,RankingVisibilityUpdate,)

from app.services.daily_performance_service import (
    get_daily_leaderboard,
    get_user_daily_performance,
    update_ranking_visibility,
)

# IMPORTANT:
# Replace this import with the actual dependency
# used in your project to retrieve the logged-in user.
from app.api.auth import get_current_user


router = APIRouter(
    prefix="/daily-performance",
    tags=["Daily Performance"],
)


@router.get(
    "/leaderboard",
    response_model=DailyLeaderboardResponse,
)
def daily_leaderboard(
    db: Session = Depends(get_db),
):
    return get_daily_leaderboard(db, limit=10)


@router.get(
    "/me",
    response_model=MyDailyPerformanceResponse,
)
def my_daily_performance(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return get_user_daily_performance(
        db=db,
        user_id=current_user.id,
    )


@router.put("/visibility")
def change_ranking_visibility(
    payload: RankingVisibilityUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        user = update_ranking_visibility(
            db=db,
            user_id=current_user.id,
            is_public=payload.ranking_public,
            display_name=payload.ranking_display_name,
        )

        return {
            "message": "Ranking visibility updated",
            "ranking_public": user.ranking_public,
            "ranking_display_name": user.ranking_display_name,
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )
