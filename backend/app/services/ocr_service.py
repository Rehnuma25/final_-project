from __future__ import annotations

import os
import shutil
import threading
from pathlib import Path
from typing import Any, Iterable

import pymupdf
import pytesseract
from PIL import Image, ImageOps, ImageSequence


class OCRService:
    """
    Local OCR service for scanned PDFs, images, and GIFs.

    Returns extracted text, page/frame metadata, OCR confidence, and review
    indicators for downstream ExtractionService and ChatService workflows.

    This class does not create chat notifications or AI answers. A
    HumanReview/Chat service must persist and display notifications.
    """

    DEFAULT_TESSERACT_PATH = r"C:/Program Files/Tesseract-OCR/tesseract.exe"
    DEFAULT_LANGUAGE = "eng"
    DEFAULT_PDF_ZOOM = 2.0
    DEFAULT_MAX_GIF_FRAMES = 10
    DEFAULT_MIN_CONFIDENCE = 40.0

    _configured = False
    _configure_lock = threading.Lock()

    # ------------------------------------------------------------
    # CONFIGURATION
    # ------------------------------------------------------------
    @classmethod
    def configure(cls) -> None:
        """Configure the local Tesseract executable once."""
        if cls._configured:
            return

        with cls._configure_lock:
            if cls._configured:
                return

            configured_path = os.getenv("TESSERACT_CMD", "").strip().strip('"')
            detected_path = shutil.which("tesseract")

            if configured_path:
                tesseract_path = Path(configured_path).expanduser()
            elif detected_path:
                tesseract_path = Path(detected_path)
            else:
                tesseract_path = Path(cls.DEFAULT_TESSERACT_PATH)

            if not tesseract_path.is_file():
                raise RuntimeError(
                    "Tesseract executable not found. "
                    f"Checked: {tesseract_path}. "
                    "Install Tesseract or set TESSERACT_CMD in .env."
                )

            pytesseract.pytesseract.tesseract_cmd = str(tesseract_path)

            try:
                version = pytesseract.get_tesseract_version()
            except Exception as exc:
                cls._configured = False
                raise RuntimeError(
                    f"Tesseract could not be started: {exc}"
                ) from exc

            cls._configured = True
            print(f"[OCR] Tesseract initialized: {version}")

    @classmethod
    def _language(cls) -> str:
        """
        OCR_LANG examples:
        - eng
        - ben
        - eng+ben

        Required Tesseract traineddata files must be installed locally.
        """
        language = os.getenv(
            "OCR_LANG",
            cls.DEFAULT_LANGUAGE,
        ).strip()
        return language or cls.DEFAULT_LANGUAGE

    @classmethod
    def _tesseract_config(cls) -> str:
        return os.getenv("TESSERACT_CONFIG", "--psm 6").strip()

    @classmethod
    def _timeout(cls) -> float:
        raw_value = os.getenv("OCR_TIMEOUT_SECONDS", "120").strip()
        try:
            timeout = float(raw_value)
        except ValueError as exc:
            raise ValueError(
                "OCR_TIMEOUT_SECONDS must be a positive number."
            ) from exc

        if timeout <= 0:
            raise ValueError("OCR_TIMEOUT_SECONDS must be greater than zero.")
        return timeout

    @classmethod
    def _minimum_confidence(cls) -> float:
        raw_value = os.getenv(
            "OCR_MIN_CONFIDENCE",
            str(cls.DEFAULT_MIN_CONFIDENCE),
        ).strip()
        try:
            value = float(raw_value)
        except ValueError as exc:
            raise ValueError(
                "OCR_MIN_CONFIDENCE must be a number from 0 to 100."
            ) from exc

        if not 0 <= value <= 100:
            raise ValueError("OCR_MIN_CONFIDENCE must be between 0 and 100.")
        return value

    @staticmethod
    def _validate_file(file_path: str, expected_suffix: str | None = None) -> Path:
        if not file_path:
            raise ValueError("A file path is required.")

        path = Path(file_path)
        if not path.is_file():
            raise FileNotFoundError(f"File not found: {path}")

        if expected_suffix:
            actual_suffix = path.suffix.lower().lstrip(".")
            if actual_suffix != expected_suffix.lower().lstrip("."):
                raise ValueError(
                    f"Expected a {expected_suffix.upper()} file, "
                    f"received {actual_suffix or 'unknown'}."
                )

        return path

    # ------------------------------------------------------------
    # IMAGE PREPROCESSING AND RECOGNITION
    # ------------------------------------------------------------
    @staticmethod
    def _prepare_image(image: Image.Image) -> Image.Image:
        """Prepare a copy of an image for OCR without changing the source."""
        if image is None:
            raise ValueError("OCR received an empty image.")

        prepared = ImageOps.exif_transpose(image)
        prepared = prepared.convert("RGB")
        prepared = ImageOps.grayscale(prepared)
        prepared = ImageOps.autocontrast(prepared)
        return prepared

    @classmethod
    def _recognize(cls, image: Image.Image) -> dict[str, Any]:
        """Recognize text and calculate mean confidence from valid words."""
        cls.configure()

        prepared = cls._prepare_image(image)
        language = cls._language()
        config = cls._tesseract_config()
        timeout = cls._timeout()

        try:
            text = pytesseract.image_to_string(
                prepared,
                lang=language,
                config=config,
                timeout=timeout,
            ).strip()

            data = pytesseract.image_to_data(
                prepared,
                lang=language,
                config=config,
                output_type=pytesseract.Output.DICT,
                timeout=timeout,
            )
        except Exception as exc:
            raise RuntimeError(f"Tesseract recognition failed: {exc}") from exc
        finally:
            prepared.close()

        confidence_values: list[float] = []
        for raw_value in data.get("conf", []):
            try:
                confidence = float(raw_value)
            except (TypeError, ValueError):
                continue

            # Tesseract uses negative values for non-word/invalid entries.
            if 0 <= confidence <= 100:
                confidence_values.append(confidence)

        average_confidence = (
            round(sum(confidence_values) / len(confidence_values), 2)
            if confidence_values else 0.0
        )

        minimum_confidence = cls._minimum_confidence()
        low_confidence = (
            bool(text) and average_confidence < minimum_confidence
        )

        return {
            "text": text,
            "character_count": len(text),
            "confidence": average_confidence,
            "ocr_used": True,
            "language": language,
            "low_confidence": low_confidence,
            "needs_human_review": not bool(text) or low_confidence,
        }

    @staticmethod
    def _confidence_average(
        results: Iterable[dict[str, Any]],
    ) -> float:
        """Average confidence over text-bearing pages/frames."""
        values: list[float] = []

        for item in results:
            if not item.get("text"):
                continue

            try:
                confidence = float(item.get("confidence", 0))
            except (TypeError, ValueError):
                continue

            if 0 <= confidence <= 100:
                values.append(confidence)

        return (
            round(sum(values) / len(values), 2)
            if values else 0.0
        )

    @staticmethod
    def _review_pages(results: Iterable[dict[str, Any]], key: str) -> list[int]:
        """Return page/frame numbers that are unreadable or low-confidence."""
        flagged: list[int] = []

        for item in results:
            if (
                not item.get("text")
                or item.get("low_confidence")
                or item.get("error")
            ):
                try:
                    flagged.append(int(item[key]))
                except (KeyError, TypeError, ValueError):
                    continue

        return flagged

    # ------------------------------------------------------------
    # IMAGE OCR
    # ------------------------------------------------------------
    @classmethod
    def ocr_image(cls, file_path: str) -> dict[str, Any]:
        path = cls._validate_file(file_path)

        try:
            with Image.open(path) as image:
                result = cls._recognize(image)

            return {
                "type": "image",
                "method": "tesseract",
                "filename": path.name,
                "page_count": 1,
                "pages": [{
                    "page": 1,
                    **result,
                }],
                "unreadable_pages": (
                    [1] if not result["text"] else []
                ),
                "average_ocr_confidence": result["confidence"],
                "extraction_success": bool(result["text"]),
                "needs_human_review": result["needs_human_review"],
                **result,
            }
        except Exception as exc:
            raise RuntimeError(
                f"Image OCR failed for {path.name}: {exc}"
            ) from exc

    # ------------------------------------------------------------
    # GIF OCR
    # ------------------------------------------------------------
    @classmethod
    def ocr_gif(
        cls,
        file_path: str,
        max_frames: int | None = None,
    ) -> dict[str, Any]:
        path = cls._validate_file(file_path, "gif")

        if max_frames is None:
            max_frames = int(
                os.getenv(
                    "OCR_MAX_GIF_FRAMES",
                    str(cls.DEFAULT_MAX_GIF_FRAMES),
                )
            )

        if max_frames < 1:
            raise ValueError("max_frames must be at least 1.")

        frame_results: list[dict[str, Any]] = []
        total_frames = 0

        try:
            with Image.open(path) as gif:
                total_frames = int(getattr(gif, "n_frames", 1))

                for index, frame in enumerate(
                    ImageSequence.Iterator(gif),
                    start=1,
                ):
                    if index > max_frames:
                        break

                    frame_results.append({
                        "frame": index,
                        **cls._recognize(frame.copy()),
                    })

            full_text = "\n\n".join(
                f"[Frame {item['frame']}]\n{item['text']}"
                for item in frame_results
                if item.get("text")
            )

            unreadable_frames = cls._review_pages(
                frame_results,
                "frame",
            )
            frames_truncated = total_frames > len(frame_results)
            average_confidence = cls._confidence_average(frame_results)

            return {
                "type": "gif",
                "method": "tesseract",
                "ocr_used": True,
                "frame_count": len(frame_results),
                "total_frame_count": total_frames,
                "frames": frame_results,
                "text": full_text,
                "character_count": len(full_text),
                "average_ocr_confidence": average_confidence,
                "unreadable_frames": unreadable_frames,
                "frames_truncated": frames_truncated,
                "extraction_success": bool(full_text),
                "needs_human_review": (
                    bool(unreadable_frames)
                    or not bool(full_text)
                    or frames_truncated
                ),
            }
        except Exception as exc:
            raise RuntimeError(
                f"GIF OCR failed for {path.name}: {exc}"
            ) from exc

    # ------------------------------------------------------------
    # PDF OCR
    # ------------------------------------------------------------
    @classmethod
    def ocr_pdf_pages(
        cls,
        file_path: str,
        page_numbers: list[int] | None = None,
        zoom: float | None = None,
    ) -> dict[str, Any]:
        """
        OCR selected 1-based PDF pages.

        page_numbers=None processes all pages. For large PDFs, callers can
        pass selected page numbers to limit OCR work.
        """
        path = cls._validate_file(file_path, "pdf")

        if zoom is None:
            try:
                zoom = float(
                    os.getenv(
                        "OCR_PDF_ZOOM",
                        str(cls.DEFAULT_PDF_ZOOM),
                    )
                )
            except ValueError as exc:
                raise ValueError("OCR_PDF_ZOOM must be a number.") from exc

        if zoom <= 0:
            raise ValueError("zoom must be greater than zero.")

        pages: list[dict[str, Any]] = []
        document = None
        total_pages = 0
        selected: list[int] = []

        try:
            cls.configure()
            document = pymupdf.open(str(path))
            total_pages = len(document)

            if page_numbers is None:
                selected = list(range(1, total_pages + 1))
            else:
                try:
                    selected = sorted(set(int(number) for number in page_numbers))
                except (TypeError, ValueError) as exc:
                    raise ValueError(
                        "page_numbers must contain valid integers."
                    ) from exc

            invalid = [
                number for number in selected
                if number < 1 or number > total_pages
            ]
            if invalid:
                raise ValueError(
                    f"PDF page number(s) out of range: {invalid}. "
                    f"Document has {total_pages} page(s)."
                )

            matrix = pymupdf.Matrix(zoom, zoom)

            for page_number in selected:
                try:
                    pdf_page = document[page_number - 1]
                    pixmap = pdf_page.get_pixmap(
                        matrix=matrix,
                        alpha=False,
                    )
                    image = Image.frombytes(
                        "RGB",
                        (pixmap.width, pixmap.height),
                        pixmap.samples,
                    )
                    try:
                        result = cls._recognize(image)
                    finally:
                        image.close()

                    pages.append({
                        "page": page_number,
                        **result,
                    })
                except Exception as exc:
                    pages.append({
                        "page": page_number,
                        "text": "",
                        "character_count": 0,
                        "confidence": 0.0,
                        "ocr_used": False,
                        "low_confidence": False,
                        "needs_human_review": True,
                        "error": str(exc),
                    })
        except Exception as exc:
            raise RuntimeError(
                f"PDF OCR failed for {path.name}: {exc}"
            ) from exc
        finally:
            if document is not None:
                document.close()

        full_text = "\n\n".join(
            f"[Page {item['page']}]\n{item['text']}"
            for item in pages
            if item.get("text")
        )

        unreadable_pages = cls._review_pages(
            pages,
            "page",
        )
        average_confidence = cls._confidence_average(pages)
        has_page_errors = any(item.get("error") for item in pages)
        selected_all_pages = len(selected) == total_pages

        return {
            "type": "pdf",
            "method": "tesseract",
            "ocr_used": any(item.get("ocr_used") for item in pages),
            "page_count": total_pages,
            "processed_page_numbers": selected,
            "pages": pages,
            "text": full_text,
            "character_count": len(full_text),
            "average_ocr_confidence": average_confidence,
            "unreadable_pages": unreadable_pages,
            "extraction_success": bool(full_text),
            "needs_human_review": (
                bool(unreadable_pages)
                or not bool(full_text)
                or has_page_errors
                or not selected_all_pages
            ),
            "partial_processing": not selected_all_pages,
            "filename": path.name,
        }

    @classmethod
    def ocr_pdf(cls, file_path: str) -> dict[str, Any]:
        """Backward-compatible method used by ExtractionService."""
        return cls.ocr_pdf_pages(file_path)

    # ------------------------------------------------------------
    # HEALTH / CONFIGURATION INFORMATION
    # ------------------------------------------------------------
    @classmethod
    def info(cls) -> dict[str, Any]:
        """Return OCR configuration without starting Tesseract."""
        return {
            "provider": "local_tesseract",
            "external_api": False,
            "configured": cls._configured,
            "language": cls._language(),
            "pdf_zoom": os.getenv(
                "OCR_PDF_ZOOM",
                str(cls.DEFAULT_PDF_ZOOM),
            ),
            "minimum_confidence": os.getenv(
                "OCR_MIN_CONFIDENCE",
                str(cls.DEFAULT_MIN_CONFIDENCE),
            ),
        }
