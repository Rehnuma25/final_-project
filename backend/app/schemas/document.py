from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    investigation_id: int
    filename: str
    file_type: str
    mime_type: str | None
    file_size: int
    sha256_hash: str
    status: str
    created_at: datetime