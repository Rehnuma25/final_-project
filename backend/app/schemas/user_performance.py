
from datetime import datetime
from typing import Literal

from pydantic import BaseModel,Field,ConfigDict


CategoryType = Literal["A","B","C","PROVISIONAL"]


class UserPerformanceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    public_display_name: str | None = None
    total_uploads: int
    valid_documents: int
    upload_score: float
    extraction_score: float
    evidence_score: float
    verification_score: float
    risk_management_score: float
    overall_score: float
    category: CategoryType
    updated_at: datetime | None = None


class LeaderboardItem(BaseModel):
    rank: int
    public_display_name: str
    overall_score: float
    category: CategoryType
    valid_documents: int


class LeaderboardResponse(BaseModel):
    total_ranked_users: int
    leaderboard: list[LeaderboardItem]


class LeaderboardVisibilityUpdate(BaseModel):
    is_public: bool
    public_display_name: str | None = Field(
        default=None,
        max_length=100
    )
