from fastapi import (
    APIRouter,
    HTTPException,
)

from pydantic import BaseModel

from app.services.retrieval_service import (
    RetrievalService,
)


router = APIRouter(
    prefix="/search",
    tags=["Search"],
)


class SearchRequest(BaseModel):

    query: str

    investigation_id: int

    document_ids: list[int] | None = None

    top_k: int = 5


@router.post(
    "",
)
def search_documents(
    payload: SearchRequest,
):

    if not payload.query.strip():

        raise HTTPException(
            status_code=400,
            detail="Query cannot be empty.",
        )

    try:

        results = (
            RetrievalService.search(
                query=payload.query,
                investigation_id=
                    payload.investigation_id,
                document_ids=
                    payload.document_ids,
                top_k=payload.top_k,
            )
        )

        return {
            "investigation_id":
                payload.investigation_id,

            "query":
                payload.query,

            "result_count":
                len(results),

            "results":
                results,
        }

    except Exception as exc:

        raise HTTPException(
            status_code=500,
            detail=(
                f"Search failed: {exc}"
            ),
        )