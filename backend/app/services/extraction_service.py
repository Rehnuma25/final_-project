from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from docx import Document as DocxDocument
from pypdf import PdfReader

from app.services.ocr_service import OCRService
from app.services.data_engine import DataEngine


class ExtractionService:
    """
    Extract searchable text and source metadata from supported files.

    The output is intended for the chunking, embedding, and vector-store
    pipeline. It does not generate AI answers, compare documents, create
    human-review notifications, or generate downloadable reports.
    """

    SUPPORTED_TYPES = {
        "pdf", "docx", "txt", "csv", "xlsx", "xls",
        "jpg", "jpeg", "png", "gif",
    }

    PDF_PAGE_TEXT_THRESHOLD = 20

    @staticmethod
    def get_file_type(filename: str) -> str:
        return Path(filename).suffix.lower().lstrip(".")

    @staticmethod
    def _validate_file(file_path: str, expected_type: str | None = None) -> Path:
        path = Path(file_path)
        if not path.is_file():
            raise FileNotFoundError(f"File not found: {file_path}")

        if expected_type:
            actual_type = ExtractionService.get_file_type(path.name)
            if actual_type != expected_type:
                raise ValueError(
                    f"Expected a {expected_type.upper()} file, "
                    f"but received {actual_type or 'unknown'}."
                )

        return path

    @staticmethod
    def _build_result(
        file_type: str,
        method: str,
        text: str,
        **metadata: Any,
    ) -> dict[str, Any]:
        cleaned_text = str(text or "").strip()
        result: dict[str, Any] = {
            "type": file_type,
            "method": method,
            "text": cleaned_text,
            "character_count": len(cleaned_text),
            "extraction_success": bool(cleaned_text),
            "needs_human_review": not bool(cleaned_text),
        }
        result.update(metadata)
        return result

    @staticmethod
    def _result_to_text(title: str, value: Any) -> str:
        if value is None:
            return ""
        try:
            serialized = json.dumps(
                value,
                ensure_ascii=False,
                indent=2,
                default=str,
            )
        except (TypeError, ValueError):
            serialized = str(value)
        return f"{title}\n{serialized}"

    # ------------------------------------------------------------
    # PDF
    # ------------------------------------------------------------
    @staticmethod
    def extract_pdf(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "pdf")

        try:
            reader = PdfReader(str(path))
            native_pages: list[dict[str, Any]] = []

            for page_number, page in enumerate(reader.pages, start=1):
                extraction_error = None
                try:
                    page_text = (page.extract_text() or "").strip()
                except Exception as exc:
                    page_text = ""
                    extraction_error = str(exc)

                native_pages.append({
                    "page": page_number,
                    "text": page_text,
                    "source": "native_text" if page_text else "no_native_text",
                    "character_count": len(page_text),
                    **(
                        {"extraction_error": extraction_error}
                        if extraction_error else {}
                    ),
                })
        except Exception as exc:
            raise RuntimeError(f"PDF text extraction failed: {exc}") from exc

        page_count = len(native_pages)
        pages = [dict(page) for page in native_pages]
        ocr_used = False
        ocr_error = None
        confidences: list[float] = []

        needs_ocr = any(
            len(page["text"]) < ExtractionService.PDF_PAGE_TEXT_THRESHOLD
            for page in native_pages
        )

        if needs_ocr and page_count:
            try:
                ocr_result = OCRService.ocr_pdf(str(path))
                if not isinstance(ocr_result, dict):
                    raise ValueError(
                        "OCRService.ocr_pdf() returned an invalid result."
                    )

                ocr_pages = ocr_result.get("pages") or []
                ocr_by_number: dict[int, dict[str, Any]] = {}

                for index, item in enumerate(ocr_pages, start=1):
                    if not isinstance(item, dict):
                        continue
                    try:
                        number = int(item.get("page", index))
                    except (TypeError, ValueError):
                        number = index
                    ocr_by_number[number] = item

                merged_pages: list[dict[str, Any]] = []
                for native in native_pages:
                    number = native["page"]
                    ocr_page = ocr_by_number.get(number, {})
                    native_text = str(native.get("text") or "").strip()
                    ocr_text = str(ocr_page.get("text") or "").strip()

                    if len(native_text) >= ExtractionService.PDF_PAGE_TEXT_THRESHOLD:
                        merged = dict(native)
                    else:
                        chosen_text = ocr_text or native_text
                        merged = {
                            "page": number,
                            "text": chosen_text,
                            "source": "ocr" if ocr_text else (
                                "native_text" if native_text else "unreadable"
                            ),
                            "character_count": len(chosen_text),
                            "ocr_used": bool(ocr_text),
                        }

                        confidence = ocr_page.get("confidence")
                        if confidence is not None and ocr_text:
                            try:
                                confidence_value = float(confidence)
                                merged["confidence"] = confidence_value
                                confidences.append(confidence_value)
                            except (TypeError, ValueError):
                                pass

                    merged_pages.append(merged)

                pages = merged_pages
                ocr_used = any(page.get("ocr_used") for page in pages)
            except Exception as exc:
                # Preserve native text if OCR is unavailable or fails.
                ocr_error = str(exc)
                pages = [dict(page) for page in native_pages]
                for page in pages:
                    if not page.get("text"):
                        page["source"] = "unreadable"

        unreadable_pages = [
            int(page["page"])
            for page in pages
            if not str(page.get("text") or "").strip()
        ]

        full_text = "\n\n".join(
            f"[Page {page['page']}]\n{str(page.get('text') or '').strip()}"
            for page in pages
            if str(page.get("text") or "").strip()
        )

        result = ExtractionService._build_result(
            "pdf",
            "pypdf+ocr" if ocr_used else (
                "pypdf_ocr_failed" if ocr_error else "pypdf"
            ),
            full_text,
            page_count=page_count,
            pages=pages,
            ocr_used=ocr_used,
            unreadable_pages=unreadable_pages,
            average_ocr_confidence=(
                round(sum(confidences) / len(confidences), 2)
                if confidences else None
            ),
            needs_human_review=bool(unreadable_pages) or not bool(full_text),
        )

        if ocr_error:
            result["ocr_error"] = ocr_error
        return result

    # ------------------------------------------------------------
    # DOCX
    # ------------------------------------------------------------
    @staticmethod
    def extract_docx(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "docx")
        try:
            document = DocxDocument(str(path))
        except Exception as exc:
            raise RuntimeError(f"DOCX extraction failed: {exc}") from exc

        text_parts: list[str] = []
        paragraph_count = 0
        table_count = 0

        for paragraph in document.paragraphs:
            value = (paragraph.text or "").strip()
            if value:
                text_parts.append(value)
                paragraph_count += 1

        for table_index, table in enumerate(document.tables, start=1):
            rows: list[str] = []
            for row in table.rows:
                cells = [" ".join((cell.text or "").split()) for cell in row.cells]
                if any(cells):
                    rows.append(" | ".join(cells))
            if rows:
                table_count += 1
                text_parts.append(
                    f"[Table {table_index}]\n" + "\n".join(rows)
                )

        for section_index, section in enumerate(document.sections, start=1):
            for label, container in (
                ("Header", section.header),
                ("Footer", section.footer),
            ):
                values = [
                    paragraph.text.strip()
                    for paragraph in container.paragraphs
                    if paragraph.text.strip()
                ]
                if values:
                    text_parts.append(
                        f"[{label} {section_index}]\n" + "\n".join(values)
                    )

        extracted_text = "\n\n".join(text_parts)
        page_text = (
            [{"page": 1, "text": extracted_text, "source": "docx"}]
            if extracted_text else []
        )

        return ExtractionService._build_result(
            "docx",
            "python-docx",
            extracted_text,
            paragraph_count=paragraph_count,
            table_count=table_count,
            pages=page_text,
            page_count=None,  # DOCX does not expose reliable pagination here.
        )

    # ------------------------------------------------------------
    # TXT
    # ------------------------------------------------------------
    @staticmethod
    def extract_txt(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "txt")
        text_value = path.read_text(encoding="utf-8", errors="replace")
        pages = (
            [{"page": 1, "text": text_value, "source": "text_file"}]
            if text_value.strip() else []
        )
        return ExtractionService._build_result(
            "txt",
            "text_extraction",
            text_value,
            pages=pages,
            page_count=1 if pages else 0,
        )

    # ------------------------------------------------------------
    # IMAGE OCR
    # ------------------------------------------------------------
    @staticmethod
    def extract_image(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path)
        result = OCRService.ocr_image(str(path))
        if not isinstance(result, dict):
            raise ValueError("OCRService.ocr_image() returned an invalid result.")

        extracted_text = result.get("text") or result.get("extracted_text") or ""
        extracted_text = str(extracted_text).strip()
        normalized = dict(result)
        normalized["text"] = extracted_text
        normalized.setdefault("type", path.suffix.lower().lstrip("."))
        normalized.setdefault("method", "ocr")
        normalized.setdefault("pages", (
            [{"page": 1, "text": extracted_text, "source": "ocr"}]
            if extracted_text else []
        ))
        normalized["character_count"] = len(extracted_text)
        normalized["extraction_success"] = bool(extracted_text)
        normalized["needs_human_review"] = not bool(extracted_text)
        return normalized

    # ------------------------------------------------------------
    # GIF OCR
    # ------------------------------------------------------------
    @staticmethod
    def extract_gif(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "gif")
        result = OCRService.ocr_gif(str(path))
        if not isinstance(result, dict):
            raise ValueError("OCRService.ocr_gif() returned an invalid result.")

        extracted_text = result.get("text") or result.get("extracted_text") or ""
        extracted_text = str(extracted_text).strip()
        normalized = dict(result)
        normalized["text"] = extracted_text
        normalized.setdefault("type", "gif")
        normalized.setdefault("method", "ocr")
        normalized.setdefault("pages", (
            [{"page": 1, "text": extracted_text, "source": "gif_ocr"}]
            if extracted_text else []
        ))
        normalized["character_count"] = len(extracted_text)
        normalized["extraction_success"] = bool(extracted_text)
        normalized["needs_human_review"] = not bool(extracted_text)
        return normalized

    # ------------------------------------------------------------
    # CSV
    # ------------------------------------------------------------
    @staticmethod
    def extract_csv(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "csv")
        try:
            inspection = DataEngine.inspect_csv(str(path))
            profile = DataEngine.profile_csv(str(path), preview_limit=20)
            quality = DataEngine.csv_quality(str(path))
            numeric_analysis = DataEngine.analyze_numeric_columns(str(path))
        except Exception as exc:
            raise RuntimeError(f"CSV analysis/extraction failed: {exc}") from exc

        text_parts = [
            ExtractionService._result_to_text("CSV Inspection", inspection),
            ExtractionService._result_to_text("CSV Profile", profile),
            ExtractionService._result_to_text("CSV Quality", quality),
            ExtractionService._result_to_text(
                "CSV Numeric Analysis", numeric_analysis
            ),
        ]
        searchable_text = "\n\n".join(
            part for part in text_parts if part.strip()
        )

        return ExtractionService._build_result(
            "csv",
            "data_engine",
            searchable_text,
            inspection=inspection,
            profile=profile,
            quality=quality,
            numeric_analysis=numeric_analysis,
            pages=(
                [{"page": 1, "text": searchable_text, "source": "csv_analysis"}]
                if searchable_text else []
            ),
            page_count=1 if searchable_text else 0,
            note=(
                "Searchable text is based on DataEngine inspection/profile "
                "and analysis output; it may not contain every raw CSV row."
            ),
        )

    # ------------------------------------------------------------
    # XLSX
    # ------------------------------------------------------------
    @staticmethod
    def extract_xlsx(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "xlsx")
        try:
            inspection = DataEngine.inspect_excel(str(path))
            profile = DataEngine.profile_excel(str(path))
            quality = DataEngine.excel_quality(str(path))
        except Exception as exc:
            raise RuntimeError(f"XLSX analysis/extraction failed: {exc}") from exc

        text_parts = [
            ExtractionService._result_to_text("Excel Inspection", inspection),
            ExtractionService._result_to_text("Excel Profile", profile),
            ExtractionService._result_to_text("Excel Quality", quality),
        ]
        searchable_text = "\n\n".join(
            part for part in text_parts if part.strip()
        )

        return ExtractionService._build_result(
            "xlsx",
            "data_engine",
            searchable_text,
            inspection=inspection,
            profile=profile,
            quality=quality,
            pages=(
                [{"page": 1, "text": searchable_text, "source": "xlsx_analysis"}]
                if searchable_text else []
            ),
            page_count=1 if searchable_text else 0,
            note=(
                "Searchable text is based on DataEngine inspection/profile "
                "and quality output; it may not contain every raw worksheet row."
            ),
        )

    # ------------------------------------------------------------
    # LEGACY XLS
    # ------------------------------------------------------------
    @staticmethod
    def extract_xls(file_path: str) -> dict[str, Any]:
        path = ExtractionService._validate_file(file_path, "xls")
        try:
            import pandas as pd
        except ImportError as exc:
            raise RuntimeError(
                "Reading .xls requires pandas and xlrd. "
                "Install them with: pip install pandas xlrd"
            ) from exc

        try:
            workbook = pd.ExcelFile(path, engine="xlrd")
            text_parts: list[str] = []
            sheet_names = list(workbook.sheet_names)

            for sheet_name in sheet_names:
                frame = pd.read_excel(
                    workbook,
                    sheet_name=sheet_name,
                    dtype=str,
                ).fillna("")
                text_parts.append(
                    f"[Sheet: {sheet_name}]\n{frame.to_string(index=False)}"
                )

            searchable_text = "\n\n".join(text_parts)
            return ExtractionService._build_result(
                "xls",
                "pandas+xlrd",
                searchable_text,
                sheet_names=sheet_names,
                pages=(
                    [{"page": 1, "text": searchable_text, "source": "xls_sheets"}]
                    if searchable_text else []
                ),
                page_count=len(sheet_names),
            )
        except Exception as exc:
            raise RuntimeError(f"XLS extraction failed: {exc}") from exc

    # ------------------------------------------------------------
    # DISPATCHER
    # ------------------------------------------------------------
    @staticmethod
    def extract(file_path: str, file_type: str | None = None) -> dict[str, Any]:
        path = Path(file_path)
        if not path.is_file():
            raise FileNotFoundError(f"File not found: {file_path}")

        normalized_type = (
            (file_type or ExtractionService.get_file_type(path.name))
            .lower()
            .lstrip(".")
        )

        if normalized_type not in ExtractionService.SUPPORTED_TYPES:
            raise ValueError(f"Unsupported file type: {normalized_type}")

        handlers = {
            "pdf": ExtractionService.extract_pdf,
            "docx": ExtractionService.extract_docx,
            "txt": ExtractionService.extract_txt,
            "jpg": ExtractionService.extract_image,
            "jpeg": ExtractionService.extract_image,
            "png": ExtractionService.extract_image,
            "gif": ExtractionService.extract_gif,
            "csv": ExtractionService.extract_csv,
            "xlsx": ExtractionService.extract_xlsx,
            "xls": ExtractionService.extract_xls,
        }

        result = handlers[normalized_type](str(path))
        result.setdefault("filename", path.name)
        result.setdefault("file_type", normalized_type)
        result.setdefault("file_size_bytes", path.stat().st_size)
        return result
