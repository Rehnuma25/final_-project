from typing import Any


class ChunkingService:
    """Create compact, provenance-aware chunks for document RAG."""

    DEFAULT_CHUNK_SIZE = 1200
    DEFAULT_CHUNK_OVERLAP = 200
    MIN_CHUNK_SIZE = 100
    MAX_CHUNK_SIZE = 4000

    @staticmethod
    def validate_configuration(
        chunk_size: int,
        chunk_overlap: int,
    ) -> None:
        if not isinstance(chunk_size, int) or chunk_size <= 0:
            raise ValueError("chunk_size must be a positive integer.")
        if not isinstance(chunk_overlap, int) or chunk_overlap < 0:
            raise ValueError("chunk_overlap must be a non-negative integer.")
        if chunk_overlap >= chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size.")
        if chunk_size < ChunkingService.MIN_CHUNK_SIZE:
            raise ValueError(
                f"chunk_size must be at least {ChunkingService.MIN_CHUNK_SIZE}."
            )
        if chunk_size > ChunkingService.MAX_CHUNK_SIZE:
            raise ValueError(
                f"chunk_size cannot exceed {ChunkingService.MAX_CHUNK_SIZE}."
            )

    @staticmethod
    def normalize_text(text: str) -> str:
        """Normalize whitespace while retaining paragraph and row boundaries."""
        if text is None:
            return ""
        value = str(text).replace("\r\n", "\n").replace("\r", "\n")
        lines = [line.rstrip() for line in value.split("\n")]
        cleaned: list[str] = []
        previous_blank = False
        for line in lines:
            line = line.strip()
            if not line:
                if cleaned and not previous_blank:
                    cleaned.append("")
                previous_blank = True
                continue
            cleaned.append(line)
            previous_blank = False
        return "\n".join(cleaned).strip()

    @staticmethod
    def _find_boundary(text: str, start: int, target_end: int) -> int:
        """Prefer paragraph/sentence/word boundaries without exceeding target_end."""
        if target_end >= len(text):
            return len(text)

        minimum_end = start + max(1, int((target_end - start) * 0.65))
        separators = ("\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " ")
        for separator in separators:
            position = text.rfind(separator, minimum_end, target_end + 1)
            if position >= minimum_end:
                return position + len(separator)
        return target_end

    @staticmethod
    def _overlap_start(text: str, chunk_start: int, chunk_end: int, overlap: int) -> int:
        if overlap <= 0:
            return chunk_end
        candidate = max(chunk_start + 1, chunk_end - overlap)
        # Move forward to a whitespace boundary to avoid starting mid-word.
        while candidate < chunk_end and not text[candidate - 1].isspace():
            candidate += 1
        return candidate if candidate < chunk_end else max(chunk_start + 1, chunk_end - overlap)

    @staticmethod
    def chunk_text(
        text: str,
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    ) -> list[str]:
        """Split text with overlap, preferring paragraph, sentence and word boundaries."""
        ChunkingService.validate_configuration(chunk_size, chunk_overlap)
        normalized = ChunkingService.normalize_text(text)
        if not normalized:
            return []
        if len(normalized) <= chunk_size:
            return [normalized]

        chunks: list[str] = []
        start = 0
        text_length = len(normalized)

        while start < text_length:
            target_end = min(start + chunk_size, text_length)
            end = ChunkingService._find_boundary(normalized, start, target_end)
            chunk = normalized[start:end].strip()
            if chunk:
                chunks.append(chunk)
            if end >= text_length:
                break
            next_start = ChunkingService._overlap_start(
                normalized, start, end, chunk_overlap
            )
            if next_start <= start:
                next_start = end
            start = next_start

        return chunks

    @staticmethod
    def chunk_pdf_pages(
        pages: list[dict[str, Any]],
        document_id: int,
        filename: str,
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    ) -> list[dict[str, Any]]:
        """Chunk page-level extraction results and retain page provenance."""
        ChunkingService.validate_configuration(chunk_size, chunk_overlap)
        chunks: list[dict[str, Any]] = []
        global_chunk_index = 0

        for page_index, page in enumerate(pages or [], start=1):
            if not isinstance(page, dict):
                continue
            page_number = page.get("page") or page.get("page_number") or page_index
            page_text = (
                page.get("text")
                or page.get("content")
                or page.get("extracted_text")
                or ""
            )
            page_chunks = ChunkingService.chunk_text(
                str(page_text), chunk_size, chunk_overlap
            )
            for page_chunk_index, chunk_text in enumerate(page_chunks):
                chunks.append({
                    "document_id": document_id,
                    "filename": filename,
                    "page_number": page_number,
                    "chunk_index": global_chunk_index,
                    "page_chunk_index": page_chunk_index,
                    "text": chunk_text,
                })
                global_chunk_index += 1
        return chunks

    @staticmethod
    def chunk_document(
        document: Any,
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    ) -> list[dict[str, Any]]:
        """Chunk one database Document object without losing its source identity."""
        ChunkingService.validate_configuration(chunk_size, chunk_overlap)
        document_id = getattr(document, "id", None)
        filename = getattr(document, "filename", None)
        extracted_text = getattr(document, "extracted_text", None)
        if not extracted_text:
            return []

        text_chunks = ChunkingService.chunk_text(
            str(extracted_text), chunk_size, chunk_overlap
        )
        return [
            {
                "document_id": document_id,
                "filename": filename,
                "page_number": None,
                "chunk_index": index,
                "page_chunk_index": None,
                "text": chunk_text,
            }
            for index, chunk_text in enumerate(text_chunks)
        ]

    @staticmethod
    def chunk_documents(
        documents: list[Any],
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    ) -> list[dict[str, Any]]:
        """Chunk multiple documents; every chunk retains its own document ID."""
        ChunkingService.validate_configuration(chunk_size, chunk_overlap)
        all_chunks: list[dict[str, Any]] = []
        for document in documents or []:
            all_chunks.extend(
                ChunkingService.chunk_document(
                    document=document,
                    chunk_size=chunk_size,
                    chunk_overlap=chunk_overlap,
                )
            )
        return all_chunks

    @staticmethod
    def statistics(chunks: list[dict[str, Any]]) -> dict[str, Any]:
        """Return chunk counts and source-document coverage."""
        if not chunks:
            return {
                "chunk_count": 0,
                "total_characters": 0,
                "average_characters": 0,
                "min_characters": 0,
                "max_characters": 0,
                "document_count": 0,
            }

        lengths = [
            len(str(chunk.get("text") or ""))
            for chunk in chunks
        ]
        document_ids = {
            chunk.get("document_id")
            for chunk in chunks
            if chunk.get("document_id") is not None
        }
        total_characters = sum(lengths)
        return {
            "chunk_count": len(chunks),
            "total_characters": total_characters,
            "average_characters": round(total_characters / len(chunks), 2),
            "min_characters": min(lengths),
            "max_characters": max(lengths),
            "document_count": len(document_ids),
        }
