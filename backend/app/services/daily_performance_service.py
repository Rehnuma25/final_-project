from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select, or_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.daily_performance import DailyPerformance
from app.models.user import User


DHAKA = ZoneInfo("Asia/Dhaka")

DOCUMENT_POINTS = 10
CHAT_POINTS = 2


def _rank_sort_key(item: dict):
    """
    1) ম্যানেজার যাদের manual_rank দিয়েছে, তারা আগে (1, 2, 3...)
    2) বাকিরা Auto: স্কোর বেশি → আপলোড বেশি → চ্যাট বেশি
    """
    manual = item.get("manual_rank")
    return (
        0 if manual is not None else 1,
        manual if manual is not None else 0,
        -item["daily_score"],
        -item["document_count"],
        -item["chat_count"],
        item["user_id"],
    )


def apply_manual_ranking(items: list[dict]) -> list[dict]:
    ordered = sorted(items, key=_rank_sort_key)
    for position, item in enumerate(ordered, start=1):
        item["rank"] = position
        item["is_manual"] = item.get("manual_rank") is not None
    return ordered


def today_dhaka():
    return datetime.now(DHAKA).date()


def record_activity(
    db: Session,
    user_id: int,
    activity_type: str,
):
    if activity_type not in ("document", "chat"):
        raise ValueError("Invalid activity type")

    document_increment = 1 if activity_type == "document" else 0
    chat_increment = 1 if activity_type == "chat" else 0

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
                DailyPerformance.document_count + document_increment,
            "chat_count":
                DailyPerformance.chat_count + chat_increment,
            "daily_score":
                DailyPerformance.daily_score + score_increment,
            "updated_at": datetime.now(DHAKA),
        },
    )

    db.execute(stmt)
    db.commit()


def get_all_daily_rankings(db: Session):
    activity_date = today_dhaka()

    # User থেকে শুরু করে DailyPerformance কে outer join করা হয়েছে,
    # যাতে আজ অ্যাক্টিভিটি না থাকলেও manual rank পাওয়া ইউজার তালিকায় থাকে।
    results = db.execute(
        select(
            User.id.label("user_id"),
            User.ranking_public,
            User.ranking_display_name,
            User.manual_rank,
            DailyPerformance.document_count,
            DailyPerformance.chat_count,
            DailyPerformance.daily_score,
        )
        .outerjoin(
            DailyPerformance,
            (DailyPerformance.user_id == User.id)
            & (DailyPerformance.activity_date == activity_date),
        )
        .where(
            User.is_active.is_(True),
            or_(
                User.role == "employee",
                DailyPerformance.user_id.is_not(None),
            ),
        )
    ).all()

    rankings = []

    for row in results:
        rankings.append({
            "user_id": row.user_id,
            "display_name": (
                row.ranking_display_name
                if row.ranking_public and row.ranking_display_name
                else None
            ),
            "is_public": bool(row.ranking_public),
            "manual_rank": row.manual_rank,
            "document_count": row.document_count or 0,
            "chat_count": row.chat_count or 0,
            "daily_score": float(row.daily_score or 0),
        })

    # rank বসানো এবং sort এখানেই হচ্ছে (manual আগে, তারপর auto)
    return apply_manual_ranking(rankings)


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
            "is_manual": item["is_manual"],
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

    my_item = next(
        (item for item in rankings if item["user_id"] == user_id),
        None,
    )

    user_rank = my_item["rank"] if my_item else None
    is_manual = my_item["is_manual"] if my_item else False

    return {
        "activity_date": activity_date,
        "document_count": activity.document_count if activity else 0,
        "chat_count": activity.chat_count if activity else 0,
        "daily_score": float(activity.daily_score) if activity else 0.0,
        "rank": user_rank,
        "is_champion": user_rank == 1,
        "is_manual": is_manual,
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
        raise ValueError("Display name is required for public ranking")

    user.ranking_public = is_public
    user.ranking_display_name = (
        display_name.strip() if is_public and display_name else None
    )

    db.commit()
    db.refresh(user)

    return user


def list_rankable_users(db: Session) -> list[User]:
    # শুধু employee রোল; দরকার হলে এখানে role বদলান
    return (
        db.query(User)
        .filter(User.role == "employee")
        .filter(User.is_active.is_(True))
        .order_by(User.id)
        .all()
    )


def set_manual_rank(db: Session, user_id: int, rank: int | None) -> User:
    user = db.query(User).filter(User.id == user_id).first()

    if not user or user.role != "employee":
        raise ValueError("User not found")

    if rank is not None:
        # একই রাঙ্ক অন্য কারও থাকলে সে আবার Auto হবে
        db.query(User).filter(
            User.manual_rank == rank,
            User.id != user_id,
        ).update({User.manual_rank: None})

    user.manual_rank = rank
    db.commit()
    db.refresh(user)
    return user