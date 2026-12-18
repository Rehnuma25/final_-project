from pathlib import Path
from typing import Any

import duckdb
import openpyxl


class DataEngine:
    """
    Production-oriented data analysis engine.

    Design goals:
    - Handle large CSV files without loading everything into Python.
    - Inspect XLSX workbooks using streaming/read-only mode.
    - Generate compact evidence summaries.
    - Detect missing values and duplicate rows.
    - Detect basic numeric statistics.
    - Keep heavy datasets outside the LLM layer.

    Supported:
    - CSV
    - XLSX / XLS (Excel)
    - PDF (text-layer inspection; scanned PDFs need OCR)
    - Images: PNG, JPG, JPEG, TIFF, BMP, WEBP (metadata inspection)
    """

    # ============================================================
    # CONFIGURATION
    # ============================================================

    PREVIEW_ROWS = 10

    MAX_NUMERIC_COLUMNS_FOR_ANALYSIS = 30

    # ============================================================
    # VALIDATE FILE
    # ============================================================

    @staticmethod
    def validate_file(file_path: str) -> Path:
        """
        Validate that the input path exists and is a file.
        """

        path = Path(file_path)

        if not path.exists():
            raise FileNotFoundError(
                f"File not found: {file_path}"
            )

        if not path.is_file():
            raise ValueError(
                f"Path is not a file: {file_path}"
            )

        return path

    # ============================================================
    # FILE TYPE
    # ============================================================

    @staticmethod
    def get_file_type(file_path: str) -> str:
        """
        Return normalized file extension.

        Example:
            transactions.csv -> csv
            report.xlsx -> xlsx
        """

        return (
            Path(file_path)
            .suffix
            .lower()
            .lstrip(".")
        )

    # ============================================================
    # CSV INSPECTION
    # ============================================================

    @staticmethod
    def inspect_csv(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Inspect basic CSV information.
        """

        path = DataEngine.validate_file(
            file_path
        )

        query = """
            SELECT COUNT(*) AS total_rows
            FROM read_csv_auto(?)
        """

        with duckdb.connect() as conn:

            result = conn.execute(
                query,
                [str(path)],
            ).fetchone()

        total_rows = (
            int(result[0])
            if result
            else 0
        )

        return {
            "file_type": "csv",
            "total_rows": total_rows,
        }

    # ============================================================
    # CSV PROFILE
    # ============================================================

    @staticmethod
    def profile_csv(
        file_path: str,
        preview_limit: int = 20,
    ) -> dict[str, Any]:
        """
        Generate CSV schema and preview.
        """

        path = DataEngine.validate_file(
            file_path
        )

        # LIMIT is interpolated only after strict integer validation.
        # Keep the result independent of Polars so the backend does not
        # require an additional dataframe dependency just for previews.
        try:
            preview_limit = int(preview_limit)
        except (TypeError, ValueError) as exc:
            raise ValueError("preview_limit must be a positive integer") from exc
        if preview_limit < 1:
            raise ValueError("preview_limit must be a positive integer")
        preview_limit = min(preview_limit, 500)

        query = f"""
            SELECT *
            FROM read_csv_auto(?)
            LIMIT {preview_limit}
        """

        with duckdb.connect() as conn:
            cursor = conn.execute(query, [str(path)])
            columns = [item[0] for item in cursor.description or []]
            schema = {
                item[0]: str(item[1])
                for item in cursor.description or []
            }
            rows = cursor.fetchall()

        preview_rows = [
            {column: value for column, value in zip(columns, row)}
            for row in rows
        ]

        return {
            "file_type": "csv",
            "columns": [str(column) for column in columns],
            "preview_rows": preview_rows,
            "schema": schema,
            "preview_row_count": len(preview_rows),
            "preview_limit": preview_limit,
        }

    # ============================================================
    # CSV QUALITY
    # ============================================================

    @staticmethod
    def csv_quality(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Large-file-safe CSV quality analysis.

        Detects:
        - total rows
        - total columns
        - missing cells
        - missing values by column
        - duplicate rows
        - quality score
        """

        path = DataEngine.validate_file(
            file_path
        )

        with duckdb.connect() as conn:

            # ----------------------------------------------------
            # Basic metadata
            # ----------------------------------------------------

            metadata = conn.execute(
                """
                SELECT *
                FROM read_csv_auto(?)
                LIMIT 0
                """,
                [str(path)],
            )

            columns = [
                description[0]
                for description in metadata.description
            ]

            total_rows_result = conn.execute(
                """
                SELECT COUNT(*)
                FROM read_csv_auto(?)
                """,
                [str(path)],
            ).fetchone()

            total_rows = int(
                total_rows_result[0]
            )

            total_columns = len(columns)

            # ----------------------------------------------------
            # Empty dataset
            # ----------------------------------------------------

            if total_rows == 0:

                return {
                    "file_type": "csv",
                    "total_rows": 0,
                    "total_columns": total_columns,
                    "columns": columns,
                    "missing_cells": 0,
                    "missing_ratio": 0.0,
                    "missing_by_column": {},
                    "duplicate_rows": 0,
                    "duplicate_ratio": 0.0,
                    "quality_score": 0.0,
                }

            # ----------------------------------------------------
            # NULL / MISSING VALUE COUNT
            # ----------------------------------------------------

            null_expressions = []

            for column in columns:

                safe_column = (
                    '"'
                    + column.replace('"', '""')
                    + '"'
                )

                null_expressions.append(
                    f"""
                    SUM(
                        CASE
                            WHEN {safe_column} IS NULL
                            THEN 1
                            ELSE 0
                        END
                    ) AS "{column}"
                    """
                )

            null_query = f"""
                SELECT
                    {",".join(null_expressions)}
                FROM read_csv_auto(?)
            """

            null_result = conn.execute(
                null_query,
                [str(path)],
            ).fetchone()

            missing_by_column = {}

            for column, value in zip(
                columns,
                null_result,
            ):

                missing_by_column[column] = int(
                    value or 0
                )

            missing_cells = sum(
                missing_by_column.values()
            )

            total_cells = (
                total_rows
                * total_columns
            )

            missing_ratio = (
                missing_cells / total_cells
                if total_cells
                else 0.0
            )

            # ----------------------------------------------------
            # DUPLICATE DETECTION
            # ----------------------------------------------------

            duplicate_rows = 0

            try:

                distinct_result = conn.execute(
                    """
                    SELECT COUNT(*)
                    FROM (
                        SELECT DISTINCT *
                        FROM read_csv_auto(?)
                    )
                    """,
                    [str(path)],
                ).fetchone()

                distinct_rows = int(
                    distinct_result[0]
                )

                duplicate_rows = max(
                    0,
                    total_rows - distinct_rows,
                )

            except Exception:

                # Do not break the entire pipeline
                # if duplicate detection fails.
                duplicate_rows = 0

            duplicate_ratio = (
                duplicate_rows / total_rows
                if total_rows
                else 0.0
            )

            # ----------------------------------------------------
            # QUALITY SCORE
            # ----------------------------------------------------

            score = 100.0

            score -= (
                missing_ratio * 40
            )

            score -= (
                duplicate_ratio * 30
            )

            score = max(
                0.0,
                min(
                    100.0,
                    score,
                ),
            )

        return {
            "file_type": "csv",
            "total_rows": total_rows,
            "total_columns": total_columns,
            "columns": columns,
            "missing_cells": missing_cells,
            "missing_ratio": round(
                missing_ratio,
                6,
            ),
            "missing_by_column": missing_by_column,
            "duplicate_rows": duplicate_rows,
            "duplicate_ratio": round(
                duplicate_ratio,
                6,
            ),
            "quality_score": round(
                score,
                2,
            ),
        }

    # ============================================================
    # NUMERIC ANALYSIS
    # ============================================================

    @staticmethod
    def analyze_numeric_columns(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Calculate basic statistics for numeric CSV columns.

        The complete dataset stays inside DuckDB.
        """

        path = DataEngine.validate_file(
            file_path
        )

        with duckdb.connect() as conn:

            describe_result = conn.execute(
                """
                DESCRIBE
                SELECT *
                FROM read_csv_auto(?)
                """,
                [str(path)],
            ).fetchall()

            numeric_types = {
                "BIGINT",
                "INTEGER",
                "DOUBLE",
                "DECIMAL",
                "HUGEINT",
                "FLOAT",
                "SMALLINT",
                "TINYINT",
                "UBIGINT",
                "UINTEGER",
                "USMALLINT",
                "UTINYINT",
            }

            numeric_columns = []

            for row in describe_result:

                column_name = row[0]

                column_type = str(
                    row[1]
                ).upper()

                if any(
                    numeric_type in column_type
                    for numeric_type in numeric_types
                ):

                    numeric_columns.append(
                        column_name
                    )

            numeric_columns = (
                numeric_columns[
                    : DataEngine.MAX_NUMERIC_COLUMNS_FOR_ANALYSIS
                ]
            )

            statistics = {}

            for column in numeric_columns:

                safe_column = (
                    '"'
                    + column.replace('"', '""')
                    + '"'
                )

                query = f"""
                    SELECT
                        COUNT({safe_column}) AS count,
                        MIN({safe_column}) AS min,
                        MAX({safe_column}) AS max,
                        AVG({safe_column}) AS average,
                        STDDEV_POP({safe_column}) AS stddev
                    FROM read_csv_auto(?)
                """

                result = conn.execute(
                    query,
                    [str(path)],
                ).fetchone()

                statistics[column] = {
                    "count": int(
                        result[0] or 0
                    ),
                    "min": result[1],
                    "max": result[2],
                    "average": result[3],
                    "stddev": result[4],
                }

        return {
            "file_type": "csv",
            "numeric_column_count": len(
                numeric_columns
            ),
            "numeric_columns": statistics,
        }

    # ============================================================
    # XLSX INSPECTION
    # ============================================================

    @staticmethod
    def inspect_excel(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Inspect XLSX workbook structure.

        Uses read-only mode.
        """

        path = DataEngine.validate_file(
            file_path
        )

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )

        sheets = []

        try:

            for worksheet in workbook.worksheets:

                sheets.append(
                    {
                        "name": worksheet.title,
                        "max_row": worksheet.max_row,
                        "max_column": worksheet.max_column,
                    }
                )

        finally:

            workbook.close()

        return {
            "file_type": "xlsx",
            "sheet_count": len(sheets),
            "sheets": sheets,
        }

    # ============================================================
    # XLSX STREAMING PROFILE
    # ============================================================

    @staticmethod
    def profile_excel(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Profile XLSX using streaming/read-only access.

        Only a small preview is collected.
        """

        path = DataEngine.validate_file(
            file_path
        )

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )

        sheets = []

        try:

            for worksheet in workbook.worksheets:

                rows = worksheet.iter_rows(
                    values_only=True
                )

                preview = []

                for row_index, row in enumerate(
                    rows
                ):

                    if (
                        row_index
                        >= DataEngine.PREVIEW_ROWS
                    ):
                        break

                    preview.append(
                        list(row)
                    )

                sheets.append(
                    {
                        "name": worksheet.title,
                        "max_row": worksheet.max_row,
                        "max_column": worksheet.max_column,
                        "preview": preview,
                    }
                )

        finally:

            workbook.close()

        return {
            "file_type": "xlsx",
            "sheet_count": len(sheets),
            "sheets": sheets,
        }

    # ============================================================
    # EXCEL HEADER ONLY
    # ============================================================

    @staticmethod
    def get_excel_columns(
        file_path: str,
        sheet_name: str | None = None,
    ) -> list[str]:
        """
        Return only the first row/header columns.
        """

        path = DataEngine.validate_file(
            file_path
        )

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )

        try:

            if sheet_name:

                if (
                    sheet_name
                    not in workbook.sheetnames
                ):

                    raise ValueError(
                        f"Sheet not found: {sheet_name}"
                    )

                worksheet = workbook[
                    sheet_name
                ]

            else:

                if not workbook.worksheets:

                    return []

                worksheet = workbook.worksheets[
                    0
                ]

            rows = worksheet.iter_rows(
                min_row=1,
                max_row=1,
                values_only=True,
            )

            try:

                header_row = next(rows)

            except StopIteration:

                header_row = []

            columns = [
                str(value).strip()
                if value is not None
                else f"column_{index + 1}"
                for index, value in enumerate(
                    header_row
                )
            ]

            return columns

        finally:

            workbook.close()

    # ============================================================
    # EXCEL PREVIEW
    # ============================================================

    @staticmethod
    def preview_excel(
        file_path: str,
        sheet_name: str | None = None,
        limit: int = 20,
    ) -> dict[str, Any]:
        """
        Return a small Excel preview.
        """

        path = DataEngine.validate_file(
            file_path
        )

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )

        try:

            if sheet_name:

                if (
                    sheet_name
                    not in workbook.sheetnames
                ):

                    raise ValueError(
                        f"Sheet not found: {sheet_name}"
                    )

                worksheet = workbook[
                    sheet_name
                ]

            else:

                if not workbook.worksheets:

                    return {
                        "sheet": None,
                        "columns": [],
                        "rows": [],
                        "returned_rows": 0,
                    }

                worksheet = workbook.worksheets[
                    0
                ]

            rows = worksheet.iter_rows(
                values_only=True
            )

            try:

                header_row = next(rows)

            except StopIteration:

                return {
                    "sheet": worksheet.title,
                    "columns": [],
                    "rows": [],
                    "returned_rows": 0,
                }

            columns = [
                str(value).strip()
                if value is not None
                else f"column_{index + 1}"
                for index, value in enumerate(
                    header_row
                )
            ]

            records = []

            for row in rows:

                record = {}

                for index, value in enumerate(
                    row
                ):

                    if index >= len(columns):
                        continue

                    record[
                        columns[index]
                    ] = value

                records.append(record)

                if len(records) >= limit:
                    break

            return {
                "sheet": worksheet.title,
                "columns": columns,
                "rows": records,
                "returned_rows": len(records),
            }

        finally:

            workbook.close()

    # ============================================================
    # XLSX QUALITY
    # ============================================================

    @staticmethod
    def excel_quality(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Streaming quality analysis for XLSX.

        Detects:
        - total rows
        - total columns
        - missing cells
        - duplicate rows
        - quality score
        """

        path = DataEngine.validate_file(
            file_path
        )

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )

        sheet_results = []

        try:

            for worksheet in workbook.worksheets:

                total_rows = 0
                missing_cells = 0
                duplicate_rows = 0

                seen_rows = set()

                for row in worksheet.iter_rows(
                    values_only=True
                ):

                    total_rows += 1

                    normalized_row = tuple(
                        ""
                        if value is None
                        else str(value).strip()
                        for value in row
                    )

                    missing_cells += sum(
                        value is None
                        for value in row
                    )

                    # Store the normalized tuple itself rather than only its
                    # hash; this avoids treating hash collisions as duplicates.
                    if normalized_row in seen_rows:
                        duplicate_rows += 1
                    else:
                        seen_rows.add(normalized_row)

                total_columns = (
                    worksheet.max_column
                    or 0
                )

                total_cells = (
                    total_rows
                    * total_columns
                )

                missing_ratio = (
                    missing_cells / total_cells
                    if total_cells
                    else 0.0
                )

                duplicate_ratio = (
                    duplicate_rows / total_rows
                    if total_rows
                    else 0.0
                )

                score = 100.0

                score -= (
                    missing_ratio * 40
                )

                score -= (
                    duplicate_ratio * 30
                )

                score = max(
                    0.0,
                    min(
                        100.0,
                        score,
                    ),
                )

                sheet_results.append(
                    {
                        "sheet": worksheet.title,
                        "total_rows": total_rows,
                        "total_columns": total_columns,
                        "missing_cells": missing_cells,
                        "missing_ratio": round(
                            missing_ratio,
                            6,
                        ),
                        "duplicate_rows": duplicate_rows,
                        "duplicate_ratio": round(
                            duplicate_ratio,
                            6,
                        ),
                        "quality_score": round(
                            score,
                            2,
                        ),
                    }
                )

        finally:

            workbook.close()

        return {
            "file_type": "xlsx",
            "sheet_count": len(
                sheet_results
            ),
            "sheets": sheet_results,
        }





    @staticmethod
    def profile_excel(
        file_path: str,
        sample_rows: int = 100,
    ) -> dict[str, Any]:
        """
        Profile every worksheet using read-only streaming.

        The original public method and result keys are preserved. Each
        sheet includes column names, a bounded sample, and worksheet
        dimensions so downstream extraction/RAG code can retain context.
        """
        path = DataEngine.validate_file(file_path)
        try:
            sample_rows = int(sample_rows)
        except (TypeError, ValueError) as exc:
            raise ValueError("sample_rows must be a non-negative integer") from exc
        if sample_rows < 0:
            raise ValueError("sample_rows must be a non-negative integer")
        sample_rows = min(sample_rows, 1000)

        workbook = openpyxl.load_workbook(
            path,
            read_only=True,
            data_only=True,
        )
        sheets = []
        try:
            for worksheet in workbook.worksheets:
                rows = worksheet.iter_rows(values_only=True)
                header = next(rows, None)

                if header is None:
                    sheets.append({
                        "name": worksheet.title,
                        "columns": [],
                        "sample_rows": [],
                        "sample_row_count": 0,
                        "preview": [],
                        "max_row": worksheet.max_row,
                        "max_column": worksheet.max_column,
                    })
                    continue

                columns = [
                    str(value).strip() if value is not None and str(value).strip()
                    else f"column_{index + 1}"
                    for index, value in enumerate(header)
                ]
                sample = []
                for row in rows:
                    if len(sample) >= sample_rows:
                        break
                    # Keep column alignment and avoid index errors on ragged rows.
                    values = list(row)
                    if len(values) < len(columns):
                        values.extend([None] * (len(columns) - len(values)))
                    record = {
                        columns[index]: values[index]
                        for index in range(len(columns))
                    }
                    sample.append(record)

                sheets.append({
                    "name": worksheet.title,
                    "columns": columns,
                    "sample_rows": sample,
                    "sample_row_count": len(sample),
                    # Compatibility with the earlier profile_excel response.
                    "preview": [list(row.values()) for row in sample[:DataEngine.PREVIEW_ROWS]],
                    "max_row": worksheet.max_row,
                    "max_column": worksheet.max_column,
                })
        finally:
            workbook.close()

        return {
            "file_type": "xlsx",
            "sheet_count": len(sheets),
            "sheets": sheets,
        }

    # ============================================================
    # PDF INSPECTION
    # ============================================================

    @staticmethod
    def inspect_pdf(file_path: str) -> dict[str, Any]:
        """Inspect PDF metadata and extract available text per page.

        This does not perform OCR. Scanned/image-only pages are marked as
        requiring OCR so the ExtractionService OCR pipeline can process them.
        """
        path = DataEngine.validate_file(file_path)
        try:
            from pypdf import PdfReader
        except ImportError as exc:
            raise RuntimeError(
                "PDF inspection requires pypdf. Install it with: pip install pypdf"
            ) from exc

        reader = PdfReader(str(path))
        pages = []
        total_chars = 0
        pages_needing_ocr = []

        for index, page in enumerate(reader.pages, start=1):
            try:
                page_text = (page.extract_text() or "").strip()
            except Exception:
                page_text = ""
            total_chars += len(page_text)
            needs_ocr = not bool(page_text)
            if needs_ocr:
                pages_needing_ocr.append(index)
            pages.append({
                "page_number": index,
                "text": page_text,
                "character_count": len(page_text),
                "requires_ocr": needs_ocr,
            })

        metadata = reader.metadata
        return {
            "file_type": "pdf",
            "page_count": len(reader.pages),
            "total_text_characters": total_chars,
            "pages_needing_ocr": pages_needing_ocr,
            "metadata": {
                "title": getattr(metadata, "title", None) if metadata else None,
                "author": getattr(metadata, "author", None) if metadata else None,
                "subject": getattr(metadata, "subject", None) if metadata else None,
                "creator": getattr(metadata, "creator", None) if metadata else None,
            },
            "pages": pages,
            "ocr_required": bool(pages_needing_ocr),
        }

    # ============================================================
    # IMAGE INSPECTION
    # ============================================================

    @staticmethod
    def inspect_image(file_path: str) -> dict[str, Any]:
        """Inspect image metadata. OCR/vision extraction is handled separately."""
        path = DataEngine.validate_file(file_path)
        try:
            from PIL import Image
        except ImportError as exc:
            raise RuntimeError(
                "Image inspection requires Pillow. Install it with: pip install Pillow"
            ) from exc

        try:
            with Image.open(path) as image_file:
                image_file.verify()
            with Image.open(path) as image_file:
                return {
                    "file_type": "image",
                    "format": image_file.format,
                    "width": int(image_file.width),
                    "height": int(image_file.height),
                    "mode": image_file.mode,
                    "frame_count": int(getattr(image_file, "n_frames", 1)),
                    "has_transparency": "A" in image_file.getbands(),
                    "ocr_or_vision_required": True,
                }
        except Exception as exc:
            raise ValueError(f"Unable to read image file: {exc}") from exc

    # ============================================================
    # LEGACY XLS INSPECTION
    # ============================================================

    @staticmethod
    def inspect_legacy_xls(file_path: str) -> dict[str, Any]:
        """Inspect .xls files when the optional xlrd dependency is installed."""
        path = DataEngine.validate_file(file_path)
        try:
            import pandas as pd
        except ImportError as exc:
            raise RuntimeError(
                "Legacy XLS inspection requires pandas and xlrd. Install: pip install pandas xlrd"
            ) from exc
        try:
            workbook = pd.ExcelFile(path, engine="xlrd")
            sheets = []
            for sheet_name in workbook.sheet_names:
                frame = pd.read_excel(workbook, sheet_name=sheet_name, nrows=10)
                sheets.append({
                    "sheet_name": sheet_name,
                    "columns": [str(column) for column in frame.columns],
                    "preview_rows": frame.fillna("").to_dict(orient="records"),
                })
            return {"file_type": "xls", "sheet_count": len(sheets), "sheets": sheets}
        except Exception as exc:
            raise ValueError(f"Unable to inspect XLS workbook: {exc}") from exc

    # UNIFIED DATA ANALYSIS
    # ============================================================

    @staticmethod
    def analyze(
        file_path: str,
    ) -> dict[str, Any]:
        """
        Unified entry point.

        Automatically selects the correct
        processing pipeline.
        """

        file_type = (
            DataEngine.get_file_type(
                file_path
            )
        )

        # --------------------------------------------------------
        # CSV
        # --------------------------------------------------------

        if file_type == "csv":

            return {
                "file_type": "csv",

                "inspection": (
                    DataEngine.inspect_csv(
                        file_path
                    )
                ),

                "profile": (
                    DataEngine.profile_csv(
                        file_path
                    )
                ),

                "quality": (
                    DataEngine.csv_quality(
                        file_path
                    )
                ),

                "numeric_analysis": (
                    DataEngine.analyze_numeric_columns(
                        file_path
                    )
                ),
            }

        # --------------------------------------------------------
        # XLSX
        # --------------------------------------------------------

        if file_type == "xlsx":

            return {
                "file_type": "xlsx",

                "inspection": (
                    DataEngine.inspect_excel(
                        file_path
                    )
                ),

                "profile": (
                    DataEngine.profile_excel(
                        file_path
                    )
                ),

                "quality": (
                    DataEngine.excel_quality(
                        file_path
                    )
                ),
            }

        # --------------------------------------------------------
        # XLS
        # --------------------------------------------------------

        if file_type == "xls":
            return DataEngine.inspect_legacy_xls(file_path)

        # --------------------------------------------------------
        # PDF
        # --------------------------------------------------------

        if file_type == "pdf":
            return DataEngine.inspect_pdf(file_path)

        # --------------------------------------------------------
        # IMAGE
        # --------------------------------------------------------

        if file_type in {"png", "jpg", "jpeg", "tif", "tiff", "bmp", "webp"}:
            return DataEngine.inspect_image(file_path)

        # --------------------------------------------------------
        # Unsupported
        # --------------------------------------------------------

        raise ValueError(
            f"Unsupported file type: {file_type}. Supported: CSV, XLSX, XLS, PDF, PNG, JPG, JPEG, TIFF, BMP, WEBP."
        )