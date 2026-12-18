from typing import Any


class NormalizationService:
    """
    Converts different document inspection outputs
    into a common evidence representation.

    PDF / OCR / DOCX / XLSX / CSV / IMAGE
    সবকিছুকে downstream verification-এর জন্য
    একই ধরনের structure-এ আনে.
    """

    @staticmethod
    def normalize(
        document: dict[str, Any],
    ) -> dict[str, Any]:

        file_type = (
            document.get("file_type")
            or document.get("type")
            or ""
        ).lower()

        inspection = document.get(
            "inspection",
            {},
        )

        result = {
            "document_id": document.get(
                "document_id"
            ),
            "filename": document.get(
                "filename"
            ),
            "file_type": file_type,
            "sha256": document.get(
                "sha256"
            ),
            "evidence_type": "unknown",
            "facts": [],
            "raw_inspection": inspection,
        }

        # -------------------------------------------------
        # PDF / OCR / DOCX
        # -------------------------------------------------

        if file_type in {
            "pdf",
            "docx",
        }:

            result["evidence_type"] = "text"

            pages = inspection.get(
                "pages",
                [],
            )

            for page in pages:

                text = page.get(
                    "text",
                    "",
                )

                if text.strip():

                    result["facts"].append(
                        {
                            "source_document_id":
                                document.get(
                                    "document_id"
                                ),
                            "source_page":
                                page.get("page"),
                            "type": "text",
                            "value": text.strip(),
                        }
                    )

        # -------------------------------------------------
        # IMAGE
        # -------------------------------------------------

        elif file_type in {
            "jpg",
            "jpeg",
            "png",
            "gif",
        }:

            result["evidence_type"] = "image"

            text = inspection.get(
                "text",
                "",
            )

            if text.strip():

                result["facts"].append(
                    {
                        "source_document_id":
                            document.get(
                                "document_id"
                            ),
                        "type": "ocr_text",
                        "value": text.strip(),
                    }
                )

        # -------------------------------------------------
        # XLSX / XLS / CSV
        # -------------------------------------------------

        elif file_type in {
            "xlsx",
            "xls",
            "csv",
        }:

            result["evidence_type"] = "structured"

            sheets = inspection.get(
                "sheets",
                [],
            )

            for sheet in sheets:

                result["facts"].append(
                    {
                        "source_document_id":
                            document.get(
                                "document_id"
                            ),
                        "sheet":
                            sheet.get("name"),
                        "type": "table",
                        "rows":
                            sheet.get("max_row"),
                        "columns":
                            sheet.get("max_column"),
                    }
                )

        return result