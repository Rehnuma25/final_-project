from __future__ import annotations

import threading
from pathlib import Path
from typing import Any, Mapping, Sequence

import chromadb


class VectorStoreService:
    """
    Persistent local ChromaDB vector store for financial investigations.

    Supports:
    - Single-document retrieval.
    - Multi-document retrieval within an investigation.
    - Later upload batches added to the same investigation.
    - Evidence metadata for citations and document comparison.
    - Document- and investigation-scoped deletion.
    - Legacy add_chunks keyword arguments.

    This service stores and retrieves evidence chunks. It does not generate
    answers, compare financial values, decide conflicts, create human-review
    notifications, or generate downloadable reports. Those tasks belong to
    ChatService, the review workflow, and ReportService.

    IMPORTANT:
    The API/service layer must authenticate the user and verify ownership
    before calling search(). Never trust document IDs supplied by a client
    without checking that they belong to the current user/investigation.
    """

    CHROMA_PATH = Path("storage") / "chroma"
    COLLECTION_NAME = "financial_investigation_documents"
    UPSERT_BATCH_SIZE = 100

    _client = None
    _collection = None
    _lock = threading.RLock()

    @classmethod
    def get_client(cls):
        """Create or return the persistent ChromaDB client."""
        if cls._client is None:
            with cls._lock:
                if cls._client is None:
                    cls.CHROMA_PATH.mkdir(parents=True, exist_ok=True)
                    cls._client = chromadb.PersistentClient(
                        path=str(cls.CHROMA_PATH)
                    )
        return cls._client
    @classmethod
    def get_collection(cls):
        """
        Create or return the collection.

        New collections use cosine distance, which is appropriate for
        normalized sentence-transformer embeddings. Existing collections
        retain their original ChromaDB distance configuration.
        """
        if cls._collection is None:
            with cls._lock:
                if cls._collection is None:
                    cls._collection = cls.get_client().get_or_create_collection(
                        name=cls.COLLECTION_NAME,
                        metadata={
                            "description": (
                                "Local vector store for financial "
                                "investigation evidence."
                            ),
                            "hnsw:space": "cosine",
                        },
                    )
        return cls._collection

    @staticmethod
    def _metadata_value(value: Any) -> str | int | float | bool | None:
        """Convert metadata to ChromaDB-supported scalar values."""
        if value is None:
            return None
        if isinstance(value, (str, int, float, bool)):
            return value
        return str(value)
    
    
    @classmethod
    def _clean_metadata(
        cls,
        metadata: Mapping[str, Any],
    ) -> dict[str, str | int | float | bool]:
        """Remove null values and normalize metadata to scalar values."""
        cleaned: dict[str, str | int | float | bool] = {}
        for key, value in metadata.items():
            if not isinstance(key, str) or not key.strip():
                continue
            normalized = cls._metadata_value(value)
            if normalized is not None:
                cleaned[key] = normalized
        return cleaned

    @staticmethod
    def _validate_embedding(
        embedding: Sequence[float],
        expected_dimension: int | None = None,
    ) -> list[float]:
        """Validate and normalize an embedding vector."""
        if embedding is None or isinstance(embedding, (str, bytes)):
            raise ValueError("A valid embedding vector is required.")

        try:
            vector = [float(value) for value in embedding]
        except (TypeError, ValueError) as exc:
            raise ValueError("Embedding must contain numeric values.") from exc

        if not vector:
            raise ValueError("Embedding vector cannot be empty.")

        if any(
            value != value or value in (float("inf"), float("-inf"))
            for value in vector
        ):
            raise ValueError("Embedding contains a non-finite value.")

        if expected_dimension is not None and len(vector) != expected_dimension:
            raise ValueError(
                "Embedding dimension mismatch: "
                f"expected {expected_dimension}, got {len(vector)}."
            )

        return vector
    @classmethod
    def _prepare_chunk_records(
        cls,
        chunks: Sequence[dict[str, Any]],
    ) -> tuple[list[str], list[str], list[list[float]], list[dict[str, Any]]]:
        """Validate chunk objects and convert them to ChromaDB records."""
        ids: list[str] = []
        documents: list[str] = []
        embeddings: list[list[float]] = []
        metadatas: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        embedding_dimension: int | None = None

        for index, chunk in enumerate(chunks):
            if not isinstance(chunk, dict):
                raise TypeError(f"Chunk at index {index} must be a dictionary.")

            document_id = chunk.get("document_id")
            if document_id is None:
                raise ValueError(
                    f"Chunk at index {index} is missing document_id."
                )

            text_value = str(chunk.get("text") or "").strip()
            if not text_value:
                continue

            raw_embedding = chunk.get("embedding")
            if raw_embedding is None:
                raise ValueError(
                    f"Chunk at index {index} is missing its embedding."
                )

            vector = cls._validate_embedding(
                raw_embedding,
                expected_dimension=embedding_dimension,
            )
            if embedding_dimension is None:
                embedding_dimension = len(vector)

            document_id_int = int(document_id)
            chunk_index = int(chunk.get("chunk_index", index))
            chunk_id = str(
                chunk.get("chunk_id")
                or f"document_{document_id_int}_chunk_{chunk_index}"
            )

            if chunk_id in seen_ids:
                raise ValueError(f"Duplicate chunk ID in batch: {chunk_id}")
            seen_ids.add(chunk_id)

            metadata_source = {
                key: value
                for key, value in chunk.items()
                if key not in {"text", "embedding", "chunk_id"}
            }
            metadata_source["document_id"] = document_id_int
            metadata_source["chunk_index"] = chunk_index

            if "filename" in chunk and chunk["filename"] is not None:
                metadata_source["filename"] = str(chunk["filename"])

            if "page_number" in chunk and chunk["page_number"] is not None:
                metadata_source["page_number"] = int(chunk["page_number"])

            if chunk.get("investigation_id") is not None:
                metadata_source["investigation_id"] = int(
                    chunk["investigation_id"]
                )

            ids.append(chunk_id)
            documents.append(text_value)
            embeddings.append(vector)
            metadatas.append(cls._clean_metadata(metadata_source))

        return ids, documents, embeddings, metadatas
    
    
    @classmethod
    def add_chunks(
        cls,
        chunks: Sequence[dict[str, Any]] | None = None,
        *,
        ids: Sequence[str] | None = None,
        documents: Sequence[str] | None = None,
        embeddings: Sequence[Sequence[float]] | None = None,
        metadatas: Sequence[Mapping[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """
        Store embedded chunks in ChromaDB.

        Preferred usage:
            VectorStoreService.add_chunks([
                {
                    "document_id": 1,
                    "investigation_id": 10,
                    "filename": "report.pdf",
                    "chunk_index": 0,
                    "page_number": 1,
                    "text": "Financial evidence...",
                    "embedding": [0.01, 0.02, ...],
                }
            ])

        Legacy keyword usage remains supported:
            add_chunks(
                ids=[...],
                documents=[...],
                embeddings=[...],
                metadatas=[...],
            )

        ChromaDB upsert makes repeated ingestion of the same chunk ID
        idempotent: the existing record is updated instead of duplicated.
        """
        if chunks is not None:
            if any(
                value is not None
                for value in (ids, documents, embeddings, metadatas)
            ):
                raise ValueError(
                    "Pass either chunks or legacy keyword arguments, not both."
                )

            ids_list, documents_list, embeddings_list, metadatas_list = (
                cls._prepare_chunk_records(chunks)
            )
        else:
            ids_list = [str(value) for value in (ids or [])]
            documents_list = [
                str(value).strip() for value in (documents or [])
            ]
            embeddings_list = [
                cls._validate_embedding(value) for value in (embeddings or [])
            ]
            metadatas_list = [
                cls._clean_metadata(value) for value in (metadatas or [])
            ]

        if not ids_list:
            return {
                "added": 0,
                "collection": cls.COLLECTION_NAME,
            }

        lengths = {
            len(ids_list),
            len(documents_list),
            len(embeddings_list),
            len(metadatas_list),
        }
        if len(lengths) != 1:
            raise ValueError(
                "ids, documents, embeddings and metadatas "
                "must have equal lengths."
            )

        if len(set(ids_list)) != len(ids_list):
            raise ValueError("Chunk IDs must be unique within one batch.")

        for index, text_value in enumerate(documents_list):
            if not text_value:
                raise ValueError(
                    f"Document text at index {index} cannot be empty."
                )
            if not metadatas_list[index]:
                raise ValueError(
                    f"Metadata at index {index} cannot be empty."
                )

        dimension = len(embeddings_list[0])
        for index, vector in enumerate(embeddings_list):
            if len(vector) != dimension:
                raise ValueError(
                    "All embeddings in one batch must have the same dimension. "
                    f"Index {index} has {len(vector)}, expected {dimension}."
                )

        collection = cls.get_collection()
        total_added = 0

        for start in range(0, len(ids_list), cls.UPSERT_BATCH_SIZE):
            end = start + cls.UPSERT_BATCH_SIZE
            collection.upsert(
                ids=ids_list[start:end],
                documents=documents_list[start:end],
                embeddings=embeddings_list[start:end],
                metadatas=metadatas_list[start:end],
            )
            total_added += len(ids_list[start:end])

        return {
            "added": total_added,
            "collection": cls.COLLECTION_NAME,
            "embedding_dimension": dimension,
        }

    @classmethod
    def search(
        cls,
        query_embedding: Sequence[float],
        top_k: int = 5,
        document_id: int | None = None,
        investigation_id: int | None = None,
        document_ids: Sequence[int] | None = None,
        where: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Search evidence chunks, optionally scoped to one investigation and/or
        one or more documents.

        Examples:
            # One document
            search(vector, document_id=12)

            # Multiple documents in one investigation
            search(vector, investigation_id=4, document_ids=[12, 13, 14])

            # All documents in one investigation
            search(vector, investigation_id=4)

        An explicitly empty document_ids list returns no results instead of
        accidentally performing an unfiltered search.

        The caller must authorize the investigation/document IDs before
        calling this method.
        """
        if query_embedding is None:
            raise ValueError("query_embedding is required.")

        if not isinstance(top_k, int) or isinstance(top_k, bool) or top_k <= 0:
            raise ValueError("top_k must be a positive integer.")

        query_vector = cls._validate_embedding(query_embedding)

        if document_id is not None and document_ids is not None:
            normalized_ids = [int(value) for value in document_ids]
            if int(document_id) not in normalized_ids:
                raise ValueError(
                    "document_id must be included in document_ids when both "
                    "filters are supplied."
                )

        if document_ids is not None and len(document_ids) == 0:
            return cls._empty_search_result()

        conditions: list[dict[str, Any]] = []

        if investigation_id is not None:
            conditions.append(
                {"investigation_id": int(investigation_id)}
            )

        if document_ids is not None:
            normalized_ids = sorted({int(value) for value in document_ids})
            conditions.append({"document_id": {"$in": normalized_ids}})
        elif document_id is not None:
            conditions.append({"document_id": int(document_id)})

        if where:
            conditions.append(dict(where))

        if len(conditions) == 1:
            where_filter: dict[str, Any] | None = conditions[0]
        elif len(conditions) > 1:
            where_filter = {"$and": conditions}
        else:
            where_filter = None

        collection = cls.get_collection()
        if collection.count() == 0:
            return cls._empty_search_result()

        result = collection.query(
            query_embeddings=[query_vector],
            n_results=top_k,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )
        return result

    @staticmethod
    def _empty_search_result() -> dict[str, Any]:
        """Return an empty result using ChromaDB's query result shape."""
        return {
            "ids": [[]],
            "documents": [[]],
            "metadatas": [[]],
            "distances": [[]],
        }

    @classmethod
    def count(cls) -> int:
        """Return the number of stored chunks."""
        return int(cls.get_collection().count())

    @classmethod
    def count_by_document(cls, document_id: int) -> int:
        """Return the number of chunks belonging to one document."""
        result = cls.get_collection().get(
            where={"document_id": int(document_id)},
            include=[],
        )
        return len(result.get("ids", []))

    @classmethod
    def count_by_investigation(cls, investigation_id: int) -> int:
        """Return the number of chunks belonging to one investigation."""
        result = cls.get_collection().get(
            where={"investigation_id": int(investigation_id)},
            include=[],
        )
        return len(result.get("ids", []))
    
    
    @classmethod
    def delete_document(cls, document_id: int) -> dict[str, Any]:
        """ Safely delete all ChromaDB chunks for one document and verify the deletion. """

        try:
            document_id = int(document_id)

            if document_id <= 0:
               raise ValueError("Invalid document ID.")

            with cls._lock:
                 collection = cls.get_collection()

            # Check existing chunks
            before_count = cls.count_by_document(document_id)

            # Delete only matching document chunks
            if before_count > 0:
                collection.delete(
                    where={"document_id": document_id}
                )

            # Verify deletion
            after_count = cls.count_by_document(document_id)

            if after_count != 0:
                raise RuntimeError(
                    f"Vector deletion incomplete for document "
                    f"{document_id}. Remaining chunks: {after_count}"
                )

            return {
                "success": True,
                "document_id": document_id,
                "deleted_chunks": before_count,
                "remaining_chunks": after_count,
                "message": "Document vectors deleted successfully."
            }

        except Exception:
            import logging
            logging.exception(
                "ChromaDB document deletion failed: document_id=%s",
                document_id
            )
            raise

    
    @classmethod
    def delete_investigation(cls, investigation_id: int) -> None:
        """Delete all vector chunks for one investigation."""
        cls.get_collection().delete(
            where={"investigation_id": int(investigation_id)}
        )

    @classmethod
    def reset_collection(cls) -> None:
        """
        Delete and recreate the vector collection.

        WARNING: This permanently removes every indexed chunk in the
        collection. Use only for an intentional full re-index/reset.
        """
        with cls._lock:
            client = cls.get_client()
            try:
                client.delete_collection(name=cls.COLLECTION_NAME)
            except Exception as exc:
                # ChromaDB versions expose different exception classes.
                # Ignore only the expected "collection not found" case.
                if "not found" not in str(exc).lower():
                    raise

            cls._collection = client.get_or_create_collection(
                name=cls.COLLECTION_NAME,
                metadata={
                    "description": (
                        "Local vector store for financial investigation evidence."
                    ),
                    "hnsw:space": "cosine",
                },
            )

    @classmethod
    def info(cls) -> dict[str, Any]:
        """Return local vector-store status."""
        collection = cls.get_collection()
        return {
            "provider": "ChromaDB",
            "storage": "local",
            "external_api": False,
            "path": str(cls.CHROMA_PATH),
            "collection": cls.COLLECTION_NAME,
            "vector_count": int(collection.count()),
            "embedding_dimension": collection.metadata.get(
                "embedding_dimension"
            ) if collection.metadata else None,
        }
