
from datetime import date
from pydantic import BaseModel, Field


class DailyLeaderboardItem(BaseModel):
    rank: int
    display_name: str
    document_count: int
    chat_count: int
    daily_score: float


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


class RankingVisibilityUpdate(BaseModel):
    ranking_public: bool
    ranking_display_name: str | None = Field(
        default=None,
        max_length=100,
    )
