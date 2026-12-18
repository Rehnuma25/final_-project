from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DataSourceCreate(BaseModel):
    name: str
    source_type: str
    description: str | None = None


class DataSourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    investigation_id: int
    name: str
    source_type: str
    description: str | None
    created_at: datetime