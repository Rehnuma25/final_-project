
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select, desc
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.daily_performance import DailyPerformance
from app.models.user import User


DHAKA = ZoneInfo("Asia/Dhaka")

DOCUMENT_POINTS = 10
CHAT_POINTS = 2


def today_dhaka():
    return datetime.now(DHAKA).date()


def record_activity(
    db: Session,
    user_id: int,
    activity_type: str,
):
    if activity_type not in ("document", "chat"):
        raise ValueError("Invalid activity type")

    document_increment = (
        1 if activity_type == "document" else 0
    )

    chat_increment = (
        1 if activity_type == "chat" else 0
    )

    score_increment = (
        document_increment * DOCUMENT_POINTS
        + chat_increment * CHAT_POINTS
    )

    stmt = insert(DailyPerformance).values(
        user_id=user_id,
        activity_date=today_dhaka(),
        document_count=document_increment,
        chat_count=chat_increment,
        daily_score=score_increment,
    )

    stmt = stmt.on_conflict_do_update(
        constraint="uq_daily_performance_user_date",
        set_={
            "document_count":
                DailyPerformance.document_count
                + document_increment,

            "chat_count":
                DailyPerformance.chat_count
                + chat_increment,

            "daily_score":
                DailyPerformance.daily_score
                + score_increment,

            "updated_at": datetime.now(DHAKA),
        },
    )

    db.execute(stmt)
    db.commit()


def get_all_daily_rankings(db: Session):
    activity_date = today_dhaka()

    results = db.execute(
        select(
            DailyPerformance.user_id,
            DailyPerformance.document_count,
            DailyPerformance.chat_count,
            DailyPerformance.daily_score,
            User.ranking_public,
            User.ranking_display_name,
            User.full_name,
        )
        .join(
            User,
            User.id == DailyPerformance.user_id,
        )
        .where(
            DailyPerformance.activity_date == activity_date,
            User.is_active.is_(True),
        )
        .order_by(
            desc(DailyPerformance.daily_score),
            desc(DailyPerformance.document_count),
            desc(DailyPerformance.chat_count),
            DailyPerformance.user_id.asc(),
        )
    ).all()

    rankings = []

    for rank, row in enumerate(results, start=1):
        rankings.append({
            "rank": rank,
            "user_id": row.user_id,
            "display_name": (
                row.ranking_display_name
                if row.ranking_public
                and row.ranking_display_name
                else None
            ),
            "is_public": row.ranking_public,
            "document_count": row.document_count,
            "chat_count": row.chat_count,
            "daily_score": float(row.daily_score),
        })

    return rankings


def get_daily_leaderboard(db: Session, limit: int = 10):
    rankings = get_all_daily_rankings(db)

    champion = rankings[0] if rankings else None

    public_leaderboard = [
        {
            "rank": item["rank"],
            "display_name": item["display_name"],
            "document_count": item["document_count"],
            "chat_count": item["chat_count"],
            "daily_score": item["daily_score"],
        }
        for item in rankings
        if item["is_public"] and item["display_name"]
    ][:limit]

    public_champion = None

    if champion:
        if champion["is_public"] and champion["display_name"]:
            public_champion = {
                "rank": champion["rank"],
                "display_name": champion["display_name"],
                "daily_score": champion["daily_score"],
            }
        else:
            public_champion = {
                "rank": champion["rank"],
                "display_name": "Anonymous Champion",
                "daily_score": champion["daily_score"],
            }

    return {
        "activity_date": today_dhaka(),
        "champion": public_champion,
        "leaderboard": public_leaderboard,
    }


def get_user_daily_performance(
    db: Session,
    user_id: int,
):
    activity_date = today_dhaka()

    activity = db.scalar(
        select(DailyPerformance).where(
            DailyPerformance.user_id == user_id,
            DailyPerformance.activity_date == activity_date,
        )
    )

    rankings = get_all_daily_rankings(db)

    user_rank = next(
        (
            item["rank"]
            for item in rankings
            if item["user_id"] == user_id
        ),
        None,
    )

    return {
        "activity_date": activity_date,
        "document_count": (
            activity.document_count if activity else 0
        ),
        "chat_count": (
            activity.chat_count if activity else 0
        ),
        "daily_score": (
            float(activity.daily_score) if activity else 0.0
        ),
        "rank": user_rank,
        "is_champion": user_rank == 1,
    }


def update_ranking_visibility(
    db: Session,
    user_id: int,
    is_public: bool,
    display_name: str | None,
):
    user = db.get(User, user_id)

    if not user:
        raise ValueError("User not found")

    if is_public and not display_name:
        raise ValueError(
            "Display name is required for public ranking"
        )

    user.ranking_public = is_public
    user.ranking_display_name = (
        display_name.strip() if is_public and display_name else None
    )

    db.commit()
    db.refresh(user)

    return user
