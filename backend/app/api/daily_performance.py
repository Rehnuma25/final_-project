from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.postgres import get_db

from app.schemas.daily_performance import (
    DailyLeaderboardResponse,
    MyDailyPerformanceResponse,
    RankingVisibilityUpdate,
    ManagedRankUser,
    ManagedRankUsersResponse,
    ManualRankUpdate,
)

from app.services.daily_performance_service import (
    get_daily_leaderboard,
    get_user_daily_performance,
    update_ranking_visibility,
    list_rankable_users,
    set_manual_rank,
)

from app.api.auth import get_current_user


router = APIRouter(
    prefix="/daily-performance",
    tags=["Daily Performance"],
)


# ---------- নতুন: শুধু ম্যানেজারের জন্য ----------
def require_manager(current_user=Depends(get_current_user)):
    if str(current_user.role).lower() not in ("manager", "manager2", "admin"):
        raise HTTPException(status_code=403, detail="Manager access required")
    return current_user


@router.get("/leaderboard", response_model=DailyLeaderboardResponse)
def daily_leaderboard(db: Session = Depends(get_db)):
    return get_daily_leaderboard(db, limit=10)


@router.get("/me", response_model=MyDailyPerformanceResponse)
def my_daily_performance(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return get_user_daily_performance(db=db, user_id=current_user.id)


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
        raise HTTPException(status_code=400, detail=str(error))


# ---------- নিচের দুটো সম্পূর্ণ নতুন ----------
@router.get("/manager/users", response_model=ManagedRankUsersResponse)
def manager_rank_users(
    db: Session = Depends(get_db),
    _manager=Depends(require_manager),
):
    users = list_rankable_users(db)
    return {
        "users": [
            ManagedRankUser(
                id=u.id,
                display_name=u.ranking_display_name or u.full_name or u.email,
                email=u.email,
                manual_rank=u.manual_rank,
                rank_mode="Manual" if u.manual_rank is not None else "Auto",
            )
            for u in users
        ]
    }


@router.put("/manager/users/{user_id}/rank")
def manager_set_rank(
    user_id: int,
    payload: ManualRankUpdate,
    db: Session = Depends(get_db),
    _manager=Depends(require_manager),
):
    try:
        user = set_manual_rank(db, user_id, payload.manual_rank)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    return {"message": "Rank updated", "manual_rank": user.manual_rank}