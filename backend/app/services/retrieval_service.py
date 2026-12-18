from typing import Any

from app.services.embedding_service import (
    EmbeddingService,
)

from app.services.vector_store_service import (
    VectorStoreService,
)


class RetrievalService:
    """
    Investigation-scoped RAG retrieval service.
    """

    @staticmethod
    def search(
        *,
        query: str,
        investigation_id: int,
        document_ids: list[int] | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:

        clean_query = str(
            query or ""
        ).strip()

        if not clean_query:
            return []

        query_embedding = (
            EmbeddingService.embed_text(
                clean_query
            )
        )

        result = (
            VectorStoreService.search(
                query_embedding=query_embedding,

                investigation_id=(
                    investigation_id
                ),

                document_ids=(
                    document_ids
                ),

                top_k=top_k,
            )
        )

        documents = (
            result.get(
                "documents",
                [[]],
            )[0]
        )

        metadatas = (
            result.get(
                "metadatas",
                [[]],
            )[0]
        )

        distances = (
            result.get(
                "distances",
                [[]],
            )[0]
        )

        results = []

        for index, text in enumerate(
            documents
        ):

            metadata = (
                metadatas[index]
                if index < len(
                    metadatas
                )
                else {}
            )

            distance = (
                distances[index]
                if index < len(
                    distances
                )
                else None
            )

            results.append(
                {
                    "text":
                        text,

                    "metadata":
                        metadata,

                    "distance":
                        distance,
                }
            )

        return results