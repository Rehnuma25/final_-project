from datetime import date
from pydantic import BaseModel, Field


class DailyLeaderboardItem(BaseModel):
    rank: int
    display_name: str
    document_count: int
    chat_count: int
    daily_score: float
    is_manual: bool = False          # ← নতুন


class DailyLeaderboardResponse(BaseModel):
    activity_date: date
    champion: dict | None
    leaderboard: list[DailyLeaderboardItem]


class MyDailyPerformanceResponse(BaseModel):
    activity_date: date
    document_count: int
    chat_count: int
    daily_score: float
    rank: int | None
    is_champion: bool
    is_manual: bool = False          # ← নতুন


class RankingVisibilityUpdate(BaseModel):
    ranking_public: bool
    ranking_display_name: str | None = Field(
        default=None,
        max_length=100,
    )


# ---------- নিচের অংশ সম্পূর্ণ নতুন ----------

class ManagedRankUser(BaseModel):
    id: int
    display_name: str
    email: str
    manual_rank: int | None
    rank_mode: str                   # "Manual" অথবা "Auto"


class ManagedRankUsersResponse(BaseModel):
    users: list[ManagedRankUser]


class ManualRankUpdate(BaseModel):
    # None = Auto
    manual_rank: int | None = Field(default=None, ge=1, le=100)