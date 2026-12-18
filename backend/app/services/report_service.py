from __future__ import annotations

import csv
import json
import re
from datetime import datetime, timezone
from io import BytesIO, StringIO
from pathlib import Path
from typing import Any, Iterable
from xml.sax.saxutils import escape

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image as PDFImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
)


class ReportService:
    """
    Generate concise, document-grounded reports.

    The ChatService/RAG layer is responsible for:
      - selecting relevant uploaded documents (including latest-upload priority);
      - generating the answer and comparison;
      - providing source citations and supporting snippets;
      - detecting irrelevant queries and requesting Human Review.

    This service only formats the supplied answer and its supplied evidence.
    It never invents citations, searches documents, or adds unrelated content.

    Supported formats: PDF, DOCX, XLSX, CSV and PNG.
    """

    SUPPORTED_FORMATS = {"pdf", "docx", "xlsx", "csv", "png"}
    _STOP = {
        "the", "and", "for", "are", "was", "were", "that", "this", "with", "from",
        "what", "which", "who", "when", "where", "how", "not", "found", "uploaded",
        "documents", "document", "please", "tell", "give", "show", "has", "have",
        "its", "his", "her", "their", "into", "than", "then", "also",
    }

    @classmethod
    def clean_answer(cls, answer: Any) -> str:
        text = cls._safe_string(answer)
        text = re.sub(r"\s*\[Search\s+\d+\]", "", text)
        return text.strip()
    @classmethod
    def build_table(cls, question: str, answer: str, documents: list[Any] | None = None):
        """Excel/CSV: exact counts, one column per question. Other files: 'Field: value' rows."""
        try:
            from app.services.tabular_query_service import TabularQueryService
            result = TabularQueryService.answer(question, documents or [])
        except Exception:
            result = None
        if result and result.get("items"):
            items = result["items"]
            return {
                "columns": [i["title"] for i in items],
                "rows": [[i["value"] for i in items]],
            }

        rows = []
        for line in cls._safe_string(answer).splitlines():
            line = re.sub(r"^[\-•*\s]+", "", line).strip()
            if not line or line.endswith(":") or ":" not in line:
                continue
            key, value = line.split(":", 1)
            rows.append([key.strip(), value.strip()])
        return {"columns": ["Item", "Value"], "rows": rows} if rows else None
    
    @classmethod
    def build_table_from_columns(cls, questions: list[str], documents: list[Any] | None):
        """One column per user-given title; one row of exact numbers from the file."""
        from app.services.tabular_query_service import TabularQueryService

        titles, values = [], []
        for title in questions:
            try:
                res = TabularQueryService.answer(title, documents or [])
            except Exception:
                res = None
            value = res["items"][0]["value"] if res and res.get("items") else "n/a"
            titles.append(title)
            values.append(value)
        return {"columns": titles, "rows": [values]} if titles else None

    @classmethod
    def _pdf_table(cls, table, width, style):
        from reportlab.lib import colors
        from reportlab.platypus import Table, TableStyle
        cols = table["columns"]
        data = [[Paragraph(f"<b>{escape(cls._safe_string(c))}</b>", style) for c in cols]]
        for row in table["rows"]:
            data.append([
                Paragraph(escape(cls._safe_string(c)).replace("\n", "<br/>"), style)
                for c in row
            ])
        t = Table(data, colWidths=[width / len(cols)] * len(cols), repeatRows=1, hAlign="LEFT")
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E6EEF7")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        return t

    @classmethod
    def _terms(cls, value: Any) -> set[str]:
        text = cls._safe_string(value).lower()
        text = re.sub(r"(?<=\d),(?=\d)", "", text)          # 1,200 -> 1200
        tokens = re.findall(r"[0-9a-z\u0980-\u09ff]+(?:\.[0-9]+)?", text)
        return {
            t for t in tokens
            if t not in cls._STOP and (len(t) > 2 or t.isdigit())
        }

    @classmethod
    def select_relevant_citations(
        cls,
        citations: list[dict[str, Any]] | None,
        question: str,
        answer: str,
        max_lines: int = 8,
        max_documents: int = 5,
    ) -> list[dict[str, Any]]:
        """
        Keep only the source lines that actually share facts with the answer
        or question. Nothing is generated; lines are copied from saved snippets.
        """
        answer_terms = cls._terms(answer)
        question_terms = cls._terms(question)
        if not citations:
            return []

        scored: list[tuple[int, dict[str, Any]]] = []

        for citation in citations:
            snippet = cls._safe_string(citation.get("snippet"))
            lines = [ln.strip() for ln in snippet.splitlines() if ln.strip()]

            ranked: list[tuple[int, int, str]] = []
            for position, line in enumerate(lines):
                line_terms = cls._terms(line)
                answer_hits = len(line_terms & answer_terms)
                question_hits = len(line_terms & question_terms)
                if answer_hits == 0:
                    continue
                ranked.append((answer_hits * 2 + question_hits, position, line[:300]))

            if not ranked:
                continue

            top = sorted(ranked, key=lambda item: -item[0])[:max_lines]
            top.sort(key=lambda item: item[1])      # restore original order

            item = dict(citation)
            item["snippet"] = "\n".join(line for _, _, line in top)
            scored.append((sum(score for score, _, _ in top), item))

        if not scored:
            # Nothing overlaps (e.g. computed counts): keep a short excerpt only.
            fallback = []
            for citation in list(citations)[:2]:
                item = dict(citation)
                item["snippet"] = cls._safe_string(item.get("snippet"))[:600]
                fallback.append(item)
            return fallback

        scored.sort(key=lambda pair: -pair[0])
        return [item for _, item in scored[:max_documents]]
    

    # ------------------------------------------------------------
    # BASIC HELPERS
    # ------------------------------------------------------------
    @staticmethod
    def _safe_string(value: Any) -> str:
        if value is None:
            return ""
        if isinstance(value, (dict, list, tuple)):
            return json.dumps(value, ensure_ascii=False, default=str)
        return str(value)

    @classmethod
    def _first_value(
        cls,
        item: dict[str, Any],
        keys: tuple[str, ...],
    ) -> Any:
        for key in keys:
            value = item.get(key)
            if value not in (None, ""):
                return value
        return None

    @classmethod
    def _normalise_citations(
        cls,
        citations: Iterable[dict[str, Any]] | None,
    ) -> list[dict[str, Any]]:
        """
        Accept citation field aliases from common RAG metadata schemas.

        Supported source identifiers:
          filename, file_name, source, document_name
          document_id, doc_id, id

        Supported evidence fields:
          snippet, source_snippet, text, content, page_content,
          matched_text, evidence

        The snippet must come from the retrieved source chunk. It is not
        generated or fabricated by this service.
        """
        normalized: list[dict[str, Any]] = []
        seen: set[tuple[str, str, str, str]] = set()

        for item in citations or []:
            if not isinstance(item, dict):
                continue

            filename = cls._safe_string(
                cls._first_value(
                    item,
                    ("filename", "file_name", "document_name", "source"),
                )
            ).strip()

            document_id = cls._first_value(
                item,
                ("document_id", "doc_id"),
            )

            # Do not treat a generic vector-store "id" as a document ID
            # when it is clearly a chunk identifier.
            chunk_id = cls._first_value(
                item,
                ("chunk_id", "chunkId", "vector_id"),
            )
            if document_id is None and item.get("id") is not None:
                if not chunk_id:
                    document_id = item.get("id")

            page = cls._first_value(
                item,
                ("page", "page_number", "page_num", "pageNumber"),
            )

            snippet_value = cls._first_value(
                item,
                (
                    "snippet",
                    "source_snippet",
                    "matched_text",
                    "evidence",
                    "page_content",
                    "text",
                    "content",
                ),
            )
            snippet = cls._safe_string(snippet_value).strip()

            # A citation must identify a real uploaded source and include
            # the actual retrieved text that supports the answer.
            if not filename and document_id is None:
                continue
            if not snippet:
                continue

            citation = {
                "filename": filename or f"Document {document_id}",
                "document_id": document_id,
                "page": page,
                "chunk_id": cls._safe_string(chunk_id).strip() or None,
                "snippet": snippet,
                "source_uri": cls._safe_string(
                    cls._first_value(
                        item,
                        ("source_uri", "document_url", "preview_url"),
                    )
                ).strip() or None,
                "upload_batch": cls._safe_string(
                    cls._first_value(
                        item,
                        ("upload_batch", "batch_id", "upload_batch_id"),
                    )
                ).strip() or None,
                "is_latest_upload": bool(item.get("is_latest_upload", False)),
            }

            identity = (
                str(citation["document_id"] or citation["filename"]),
                str(citation["page"] or ""),
                str(citation["chunk_id"] or ""),
                citation["snippet"],
            )
            if identity in seen:
                continue
            seen.add(identity)
            normalized.append(citation)

        return normalized

    @classmethod
    def _validate_report_input(
        cls,
        question: str,
        answer: str,
        citations: Iterable[dict[str, Any]] | None,
    ) -> list[dict[str, Any]]:
        clean_question = cls._safe_string(question).strip()
        clean_answer = cls._safe_string(answer).strip()

        if not clean_question:
            raise ValueError("A specific document-based question is required.")
        if not clean_answer:
            raise ValueError(
                "No answer was supplied. Generate an answer from the uploaded "
                "documents before creating a report."
            )

        normalized = cls._normalise_citations(citations)
        if not normalized:
            raise ValueError(
                "No usable source evidence was supplied. The chat layer must "
                "pass each citation with filename or document_id and the "
                "retrieved source snippet (snippet/text/page_content)."
            )

        return normalized

    @staticmethod
    def _normalise_images(images: Iterable[Any] | None) -> list[Any]:
        result: list[Any] = []
        for item in images or []:
            if isinstance(item, (str, Path, bytes, bytearray, BytesIO)):
                result.append(item)
            elif isinstance(item, dict):
                source = (
                    item.get("path")
                    or item.get("data")
                    or item.get("bytes")
                )
                if source is not None:
                    result.append(source)
        return result

    @staticmethod
    def _image_stream(image: Any) -> BytesIO | str:
        if isinstance(image, (bytes, bytearray)):
            return BytesIO(bytes(image))
        if isinstance(image, BytesIO):
            image.seek(0)
            return image
        path = Path(str(image)).expanduser()
        if not path.is_file():
            raise FileNotFoundError(f"Report image was not found: {path}")
        return str(path)

    @staticmethod
    def _timestamp() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    @staticmethod
    def _safe_filename(value: str) -> str:
        clean = re.sub(r"[^A-Za-z0-9._-]+", "_", value.strip())
        return clean.strip("._") or "document_based_report"

    @classmethod
    def _source_lines(cls, citations: list[dict[str, Any]]) -> list[str]:
        lines: list[str] = []
        for index, citation in enumerate(citations, start=1):
            label = citation["filename"]
            if citation.get("page") not in (None, ""):
                label += f" | Page {citation['page']}"
            if citation.get("document_id") is not None:
                label += f" | Document ID: {citation['document_id']}"
            lines.append(f"{index}. {label}")
            lines.append(citation["snippet"])
        return lines

    # ------------------------------------------------------------
    # CHART GENERATION
    # ------------------------------------------------------------
    @classmethod
    def _build_chart(
        cls,
        chart_data: dict[str, Any] | None,
    ) -> BytesIO | None:
        if not chart_data:
            return None

        labels = chart_data.get("labels") or []
        values = chart_data.get("values") or []
        if not labels or not values or len(labels) != len(values):
            raise ValueError(
                "chart_data requires equally sized non-empty labels and values."
            )

        try:
            numeric_values = [float(value) for value in values]
        except (TypeError, ValueError) as exc:
            raise ValueError("Chart values must be numeric.") from exc

        try:
            import matplotlib
            matplotlib.use("Agg")
            import matplotlib.pyplot as plt
        except ImportError as exc:
            raise RuntimeError(
                "Chart generation requires matplotlib. "
                "Install it with: pip install matplotlib"
            ) from exc

        buffer = BytesIO()
        figure, axis = plt.subplots(figsize=(8, 4.5))
        chart_type = str(chart_data.get("type", "bar")).lower()

        if chart_type == "line":
            axis.plot([str(label) for label in labels], numeric_values, marker="o")
        elif chart_type == "pie":
            axis.pie(numeric_values, labels=labels, autopct="%1.1f%%")
        elif chart_type == "bar":
            axis.bar([str(label) for label in labels], numeric_values)
        else:
            plt.close(figure)
            raise ValueError("Chart type must be bar, line, or pie.")

        axis.set_title(str(chart_data.get("title") or "Document Data"))
        if chart_type != "pie":
            axis.set_xlabel(str(chart_data.get("x_label") or "Category"))
            axis.set_ylabel(str(chart_data.get("y_label") or "Value"))
        figure.tight_layout()
        figure.savefig(buffer, format="png", dpi=160, bbox_inches="tight")
        plt.close(figure)
        buffer.seek(0)
        return buffer

    # ------------------------------------------------------------
    # PDF
    # ------------------------------------------------------------
    @classmethod
    def generate(
        cls,
        question: str,
        answer: str,
        analysis: dict | None = None,
        citations: list[dict] | None = None,
        images: list[Any] | None = None,
        chart_data: dict[str, Any] | None = None,
        table: dict[str, Any] | None = None,
    ) -> BytesIO:
        normalized_citations = cls._validate_report_input(
            question, answer, citations
        )
        image_items = cls._normalise_images(images)
        chart_buffer = cls._build_chart(chart_data)

        buffer = BytesIO()
        document = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            rightMargin=0.6 * inch,
            leftMargin=0.6 * inch,
            topMargin=0.6 * inch,
            bottomMargin=0.6 * inch,
        )

        styles = getSampleStyleSheet()
        body_style = ParagraphStyle(
            "DocumentAnswerBody",
            parent=styles["BodyText"],
            leading=14,
            spaceAfter=6,
        )

        def paragraph(value: Any) -> Paragraph:
            safe = escape(cls._safe_string(value)).replace("\n", "<br/>")
            return Paragraph(safe, body_style)

        story: list[Any] = [
            Paragraph("Document-Based Answer", styles["Title"]),
            paragraph(f"Generated: {cls._timestamp()}"),
            Spacer(1, 10),
            Paragraph("Question", styles["Heading2"]),
            paragraph(question),
            Paragraph("Relevant Answer", styles["Heading2"]),
            paragraph(answer),
        ]
        if table:
            story.append(Paragraph("Summary Table", styles["Heading2"]))
            story.append(cls._pdf_table(table, document.width, body_style))
        story.append(Paragraph("Source Evidence", styles["Heading2"]))

        for index, citation in enumerate(normalized_citations, start=1):
            source = f"{index}. {escape(citation['filename'])}"
            if citation.get("page") not in (None, ""):
                source += f" — Page {escape(str(citation['page']))}"
            if citation.get("document_id") is not None:
                source += (
                    f" — Document ID: "
                    f"{escape(str(citation['document_id']))}"
                )
            story.append(Paragraph(source, body_style))
            story.append(paragraph(citation["snippet"]))

        if chart_buffer:
            story.extend([
                Spacer(1, 10),
                Paragraph("Document Data Chart", styles["Heading2"]),
            ])
            chart_buffer.seek(0)
            story.append(PDFImage(
                chart_buffer,
                width=6.2 * inch,
                height=3.5 * inch,
                kind="proportional",
            ))

        for image_item in image_items:
            story.append(Spacer(1, 8))
            story.append(PDFImage(
                cls._image_stream(image_item),
                width=5.8 * inch,
                height=4.0 * inch,
                kind="proportional",
            ))

        document.build(story)
        buffer.seek(0)
        return buffer

    # ------------------------------------------------------------
    # DOCX
    # ------------------------------------------------------------
    @classmethod
    def generate_docx(
        cls,
        question: str,
        answer: str,
        analysis: dict | None = None,
        citations: list[dict] | None = None,
        images: list[Any] | None = None,
        chart_data: dict[str, Any] | None = None,
        table: dict[str, Any] | None = None,
    ) -> BytesIO:
        normalized_citations = cls._validate_report_input(
            question, answer, citations
        )

        try:
            from docx import Document as WordDocument
            from docx.shared import Inches
        except ImportError as exc:
            raise RuntimeError(
                "DOCX generation requires python-docx. "
                "Install it with: pip install python-docx"
            ) from exc

        doc = WordDocument()
        doc.add_heading("Document-Based Answer", 0)
        doc.add_paragraph(f"Generated: {cls._timestamp()}")
        doc.add_heading("Question", level=1)
        doc.add_paragraph(question)
        doc.add_heading("Relevant Answer", level=1)
        doc.add_paragraph(answer)
        if table:
            doc.add_heading("Summary Table", level=1)
            t = doc.add_table(rows=1, cols=len(table["columns"]))
            t.style = "Table Grid"
            for i, name in enumerate(table["columns"]):
                cell = t.rows[0].cells[i]
                cell.text = ""
                cell.paragraphs[0].add_run(cls._safe_string(name)).bold = True
            for row in table["rows"]:
                cells = t.add_row().cells
                for i, value in enumerate(row):
                    cells[i].text = cls._safe_string(value)
                    
        doc.add_heading("Source Evidence", level=1)

        for index, citation in enumerate(normalized_citations, start=1):
            label = f"{index}. {citation['filename']}"
            if citation.get("page") not in (None, ""):
                label += f" — Page {citation['page']}"
            if citation.get("document_id") is not None:
                label += f" — Document ID: {citation['document_id']}"
            doc.add_paragraph(label)
            doc.add_paragraph(citation["snippet"])

        chart = cls._build_chart(chart_data)
        if chart:
            doc.add_heading("Document Data Chart", level=1)
            chart.seek(0)
            doc.add_picture(chart, width=Inches(6.0))

        for image_item in cls._normalise_images(images):
            doc.add_picture(
                cls._image_stream(image_item),
                width=Inches(5.8),
            )
            
        
        output = BytesIO()
        doc.save(output)
        output.seek(0)
        return output

    # ------------------------------------------------------------
    # XLSX
    # ------------------------------------------------------------
    @classmethod
    def generate_xlsx(
        cls,
        question: str,
        answer: str,
        analysis: dict | None = None,
        citations: list[dict] | None = None,
        images: list[Any] | None = None,
        chart_data: dict[str, Any] | None = None,
        table: dict[str, Any] | None = None,
    ) -> BytesIO:
        normalized_citations = cls._validate_report_input(
            question, answer, citations
        )

        try:
            from openpyxl import Workbook
            from openpyxl.styles import Font, PatternFill
            from openpyxl.drawing.image import Image as ExcelImage
        except ImportError as exc:
            raise RuntimeError(
                "XLSX generation requires openpyxl. "
                "Install it with: pip install openpyxl"
            ) from exc

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Document Answer"
        sheet.append(["Document-Based Answer"])
        sheet.append(["Generated", cls._timestamp()])
        sheet.append(["Question", question])
        sheet.append(["Relevant Answer", answer])
        sheet.append([])
        sheet.append([
            "Source File",
            "Document ID",
            "Page",
            "Chunk ID",
            "Supporting Evidence",
        ])

        for citation in normalized_citations:
            sheet.append([
                citation["filename"],
                citation.get("document_id"),
                citation.get("page"),
                citation.get("chunk_id"),
                citation["snippet"],
            ])

        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF", size=14)
            cell.fill = PatternFill("solid", fgColor="173B66")
        for cell in sheet[6]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="173B66")

        for column, width in {
            "A": 32,
            "B": 18,
            "C": 12,
            "D": 18,
            "E": 90,
        }.items():
            sheet.column_dimensions[column].width = width
        sheet.freeze_panes = "A7"

        chart = cls._build_chart(chart_data)
        if chart:
            chart_sheet = workbook.create_sheet("Document Chart")
            chart_sheet["A1"] = str(
                chart_data.get("title") or "Document Data"
            )
            chart.seek(0)
            chart_sheet.add_image(ExcelImage(chart), "A3")

        for image_index, image_item in enumerate(
            cls._normalise_images(images),
            start=1,
        ):
            image_sheet = workbook.create_sheet(
                f"Source Image {image_index}"
            )
            image_source = cls._image_stream(image_item)
            if isinstance(image_source, BytesIO):
                image_source.seek(0)
            image_sheet.add_image(ExcelImage(image_source), "A1")
        if table:
            ts = workbook.create_sheet("Summary Table")
            ts.append(table["columns"])
            for row in table["rows"]:
                ts.append(row)
            for cell in ts[1]:
                cell.font = Font(bold=True)

        output = BytesIO()
        workbook.save(output)
        output.seek(0)
        return output

    # ------------------------------------------------------------
    # CSV
    # ------------------------------------------------------------
    @classmethod
    def generate_csv(
        cls,
        question: str,
        answer: str,
        analysis: dict | None = None,
        citations: list[dict] | None = None,
        table: dict[str, Any] | None = None,
    ) -> BytesIO:
        normalized_citations = cls._validate_report_input(
            question, answer, citations
        )

        output = StringIO(newline="")
        writer = csv.writer(output)
        writer.writerow(["Section", "Field", "Value"])
        writer.writerow(["Report", "Generated", cls._timestamp()])
        writer.writerow(["Question", "Question", question])
        writer.writerow(["Answer", "Relevant answer", answer])

        if table:
            writer.writerow(["Table"] + list(table["columns"]))
            for row in table["rows"]:
                writer.writerow(["Table"] + list(row))

        for index, citation in enumerate(normalized_citations, start=1):
            writer.writerow(["Source", f"{index} - filename", citation["filename"]])
            writer.writerow(["Source", f"{index} - document_id", citation.get("document_id") or ""])
            writer.writerow(["Source", f"{index} - page", citation.get("page") or ""])
            writer.writerow(["Source", f"{index} - chunk_id", citation.get("chunk_id") or ""])
            writer.writerow(["Source", f"{index} - supporting evidence", citation["snippet"]])

        buffer = BytesIO(output.getvalue().encode("utf-8-sig"))
        buffer.seek(0)
        return buffer

    # ------------------------------------------------------------
    # PNG
    # ------------------------------------------------------------
    @classmethod
    def generate_png(
        cls,
        chart_data: dict[str, Any] | None = None,
        images: list[Any] | None = None,
        table: dict[str, Any] | None = None,
    ) -> BytesIO:
        chart = cls._build_chart(chart_data)
        if chart:
            return chart

        image_items = cls._normalise_images(images)
        if not image_items:
            raise ValueError(
                "PNG output requires document-derived chart_data or an image."
            )

        try:
            from PIL import Image
        except ImportError as exc:
            raise RuntimeError(
                "PNG conversion requires Pillow. "
                "Install it with: pip install Pillow"
            ) from exc

        source = cls._image_stream(image_items[0])
        output = BytesIO()
        with Image.open(source) as image:
            image.convert("RGB").save(output, format="PNG")
        output.seek(0)
        return output

    # ------------------------------------------------------------
    # FORMAT DISPATCH
    # ------------------------------------------------------------
    @classmethod
    def generate_file(
        cls,
        *,
        file_format: str,
        question: str,
        answer: str,
        analysis: dict | None = None,
        citations: list[dict] | None = None,
        images: list[Any] | None = None,
        chart_data: dict[str, Any] | None = None,
        table: dict[str, Any] | None = None,
    ) -> tuple[BytesIO, str, str]:
        """
        Return (buffer, filename, MIME type).

        Text reports require actual source citations and supporting snippets.
        PNG requires document-derived chart data or a supplied document image.
        """
        fmt = str(file_format or "pdf").lower().strip().lstrip(".")
        if fmt not in cls.SUPPORTED_FORMATS:
            raise ValueError(
                f"Unsupported format '{fmt}'. Supported: "
                f"{', '.join(sorted(cls.SUPPORTED_FORMATS))}"
            )

        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        if fmt == "pdf":
            buffer = cls.generate(
                question, answer, analysis, citations, images, chart_data, table
            )
            mime = "application/pdf"
        elif fmt == "docx":
            buffer = cls.generate_docx(
                question, answer, analysis, citations, images, chart_data, table
            )
            mime = (
                "application/vnd.openxmlformats-officedocument."
                "wordprocessingml.document"
            )
        elif fmt == "xlsx":
            buffer = cls.generate_xlsx(
                question, answer, analysis, citations, images, chart_data, table
            )
            mime = (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            )
        elif fmt == "csv":
            buffer = cls.generate_csv(
                question, answer, analysis, citations, table
            )
            mime = "text/csv; charset=utf-8"
        else:
            buffer = cls.generate_png(chart_data, images)
            mime = "image/png"

        base_name = cls._safe_filename(question[:60])
        filename = f"document_answer_{base_name}_{stamp}.{fmt}"
        return buffer, filename, mime
