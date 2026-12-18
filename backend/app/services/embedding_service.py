from __future__ import annotations

import math
import threading
from typing import Any, Sequence

from sentence_transformers import SentenceTransformer


class EmbeddingService:
    """
    Local embedding service for document chunks and user queries.

    This service:
    - Uses the same model for document chunks and user queries.
    - Does not call OpenAI, Gemini, or any external inference API.
    - Preserves document and investigation metadata on embedded chunks.
    - Loads the model lazily and reuses the loaded instance.

    This service does NOT perform document retrieval, answer generation,
    document comparison, conflict detection, human-review notification,
    or report/file generation. Those responsibilities belong to the
    retrieval, chat, review, and report services.
    """

    MODEL_NAME = "all-MiniLM-L6-v2"
    BATCH_SIZE = 16
    NORMALIZE_EMBEDDINGS = True

    _model: SentenceTransformer | None = None
    _model_lock = threading.Lock()
    _embedding_dimension: int | None = None

    @classmethod
    def get_model(cls) -> SentenceTransformer:
        """Load the local embedding model once, on first use."""
        if cls._model is None:
            with cls._model_lock:
                # Check again after acquiring the lock so concurrent
                # requests do not load multiple model instances.
                if cls._model is None:
                    print(
                        f"Loading local embedding model: {cls.MODEL_NAME}"
                    )
                    cls._model = SentenceTransformer(cls.MODEL_NAME)
                    print("Local embedding model loaded.")

        return cls._model

    @classmethod
    def _clean_text(cls, value: Any, *, field_name: str = "text") -> str:
        """Validate and normalize a text value."""
        if value is None:
            raise ValueError(f"{field_name} cannot be empty.")

        cleaned = str(value).strip()
        if not cleaned:
            raise ValueError(f"{field_name} cannot be empty.")

        return cleaned

    @classmethod
    def _validate_embedding(
        cls,
        embedding: Sequence[float],
    ) -> list[float]:
        """Convert a model output to a finite, non-empty list of floats."""
        vector = [float(value) for value in embedding]

        if not vector:
            raise RuntimeError("The embedding model returned an empty vector.")

        if not all(math.isfinite(value) for value in vector):
            raise RuntimeError(
                "The embedding model returned a non-finite vector value."
            )

        if cls._embedding_dimension is None:
            cls._embedding_dimension = len(vector)
        elif len(vector) != cls._embedding_dimension:
            raise RuntimeError(
                "Embedding dimension mismatch: "
                f"expected {cls._embedding_dimension}, got {len(vector)}."
            )

        return vector

    @classmethod
    def embed_text(cls, text: str) -> list[float]:
        """Create an embedding for one text."""
        cleaned_text = cls._clean_text(text)
        model = cls.get_model()

        embedding = model.encode(
            cleaned_text,
            normalize_embeddings=cls.NORMALIZE_EMBEDDINGS,
            show_progress_bar=False,
            convert_to_numpy=True,
        )

        return cls._validate_embedding(embedding.tolist())

    @classmethod
    def embed_texts(cls, texts: Sequence[str]) -> list[list[float]]:
        """
        Create embeddings for multiple texts.

        Empty values are skipped. The returned list therefore corresponds
        to the non-empty input texts, in their original relative order.
        """
        if texts is None:
            raise ValueError("texts cannot be None.")

        cleaned_texts = [
            str(value).strip()
            for value in texts
            if value is not None and str(value).strip()
        ]

        if not cleaned_texts:
            return []

        model = cls.get_model()
        embeddings = model.encode(
            cleaned_texts,
            batch_size=cls.BATCH_SIZE,
            normalize_embeddings=cls.NORMALIZE_EMBEDDINGS,
            show_progress_bar=False,
            convert_to_numpy=True,
        )

        return [
            cls._validate_embedding(vector.tolist())
            for vector in embeddings
        ]

    @classmethod
    def embed_chunks(
        cls,
        chunks: Sequence[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        """
        Add an embedding to every non-empty chunk.

        Existing metadata is copied without modification. Common metadata
        fields include document_id, investigation_id, filename, page_number,
        chunk_index, and source information.
        """
        if chunks is None:
            raise ValueError("chunks cannot be None.")

        valid_chunks: list[dict[str, Any]] = []
        texts: list[str] = []

        for index, chunk in enumerate(chunks):
            if not isinstance(chunk, dict):
                raise TypeError(
                    f"Chunk at index {index} must be a dictionary."
                )

            raw_text = chunk.get("text")
            if raw_text is None:
                continue

            cleaned_text = str(raw_text).strip()
            if not cleaned_text:
                continue

            valid_chunks.append(dict(chunk))
            texts.append(cleaned_text)

        if not valid_chunks:
            return []

        embeddings = cls.embed_texts(texts)

        if len(embeddings) != len(valid_chunks):
            raise RuntimeError(
                "Embedding count does not match the number of valid chunks."
            )

        result: list[dict[str, Any]] = []
        for chunk, embedding in zip(valid_chunks, embeddings):
            enriched_chunk = dict(chunk)
            enriched_chunk["text"] = str(chunk["text"]).strip()
            enriched_chunk["embedding"] = embedding
            result.append(enriched_chunk)

        return result

    @classmethod
    def embed_query(cls, query: str) -> list[float]:
        """
        Embed a user question with exactly the same model and normalization
        settings used for document chunks.
        """
        cleaned_query = cls._clean_text(query, field_name="query")
        return cls.embed_text(cleaned_query)

    @classmethod
    def get_embedding_dimension(cls) -> int:
        """Return the vector dimension, loading the model if necessary."""
        if cls._embedding_dimension is None:
            model = cls.get_model()
            dimension = model.get_sentence_embedding_dimension()

            if dimension is None or int(dimension) <= 0:
                raise RuntimeError(
                    "Could not determine the embedding model dimension."
                )

            cls._embedding_dimension = int(dimension)

        return cls._embedding_dimension

    @classmethod
    def model_info(cls) -> dict[str, Any]:
        """Return model configuration without forcing model loading."""
        return {
            "provider": "local",
            "model": cls.MODEL_NAME,
            "external_api": False,
            "batch_size": cls.BATCH_SIZE,
            "normalize_embeddings": cls.NORMALIZE_EMBEDDINGS,
            "embedding_dimension": cls._embedding_dimension,
        }

    @classmethod
    def reset_model(cls) -> None:
        """
        Clear the cached model.

        Intended for tests or controlled model reinitialization. Do not call
        this while application requests are actively using the model.
        """
        with cls._model_lock:
            cls._model = None
            cls._embedding_dimension = None
