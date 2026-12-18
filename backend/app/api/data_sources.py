from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.postgres import get_db
from app.models.data_source import DataSource
from app.schemas.data_source import (
    DataSourceCreate,
    DataSourceResponse,
)


router = APIRouter(
    prefix="/data-sources",
    tags=["Data Sources"],
)


@router.post(
    "/{investigation_id}",
    response_model=DataSourceResponse,
)
def create_data_source(
    investigation_id: int,
    payload: DataSourceCreate,
    db: Session = Depends(get_db),
):

    source = DataSource(
        investigation_id=investigation_id,
        name=payload.name,
        source_type=payload.source_type,
        description=payload.description,
    )

    db.add(source)
    db.commit()
    db.refresh(source)

    return source