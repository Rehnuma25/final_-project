from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

from openpyxl import load_workbook


class SpreadsheetService:
    """
    Spreadsheet inspection engine.

    Designed for:
    - XLSX
    - multiple worksheets
    - large workbooks
    - low-memory inspection
    """

    SAMPLE_ROWS = 10
    MAX_HEADER_SCAN_ROWS = 20

    # ---------------------------------------------------------
    # Public API
    # ---------------------------------------------------------

    @classmethod
    def inspect_xlsx(
        cls,
        file_path: str,
    ) -> dict[str, Any]:

        path = Path(file_path)

        if not path.exists():
            raise FileNotFoundError(
                f"XLSX file not found: {file_path}"
            )

        if path.suffix.lower() != ".xlsx":
            raise ValueError(
                "SpreadsheetService expects an .xlsx file."
            )

        workbook = load_workbook(
            filename=str(path),
            read_only=True,
            data_only=True,
        )

        try:

            sheets = []

            for worksheet in workbook.worksheets:

                sheet_result = cls._inspect_sheet(
                    worksheet
                )

                sheets.append(
                    sheet_result
                )

            return {
                "file_type": "xlsx",
                "sheet_count": len(sheets),
                "sheets": sheets,
            }

        finally:

            workbook.close()

    # ---------------------------------------------------------
    # Worksheet inspection
    # ---------------------------------------------------------

    @classmethod
    def _inspect_sheet(
        cls,
        worksheet,
    ) -> dict[str, Any]:

        max_row = worksheet.max_row or 0
        max_column = worksheet.max_column or 0

        headers = cls._extract_headers(
            worksheet,
            max_column,
        )

        sample_rows = cls._extract_sample_rows(
            worksheet,
            max_column,
        )

        column_types = cls._infer_column_types(
            headers,
            sample_rows,
        )

        missing_values = cls._calculate_sample_missing(
            headers,
            sample_rows,
        )

        return {
            "name": worksheet.title,
            "max_row": max_row,
            "max_column": max_column,
            "headers": headers,
            "column_types": column_types,
            "sample_rows": sample_rows,
            "sample_missing_values": missing_values,
        }

    # ---------------------------------------------------------
    # Header extraction
    # ---------------------------------------------------------

    @classmethod
    def _extract_headers(
        cls,
        worksheet,
        max_column: int,
    ) -> list[str]:

        if max_column == 0:
            return []

        first_row = next(
            worksheet.iter_rows(
                min_row=1,
                max_row=1,
                values_only=True,
            ),
            (),
        )

        headers = []

        for index in range(max_column):

            value = (
                first_row[index]
                if index < len(first_row)
                else None
            )

            if value is None:
                header = f"column_{index + 1}"
            else:
                header = str(value).strip()

                if not header:
                    header = f"column_{index + 1}"

            headers.append(header)

        return cls._make_unique_headers(
            headers
        )

    # ---------------------------------------------------------
    # Duplicate header protection
    # ---------------------------------------------------------

    @staticmethod
    def _make_unique_headers(
        headers: list[str],
    ) -> list[str]:

        result = []
        counts: dict[str, int] = {}

        for header in headers:

            counts[header] = (
                counts.get(header, 0) + 1
            )

            if counts[header] == 1:
                result.append(header)
            else:
                result.append(
                    f"{header}_{counts[header]}"
                )

        return result

    # ---------------------------------------------------------
    # Sample rows
    # ---------------------------------------------------------

    @classmethod
    def _extract_sample_rows(
        cls,
        worksheet,
        max_column: int,
    ) -> list[dict[str, Any]]:

        rows = []

        iterator = worksheet.iter_rows(
            min_row=2,
            max_row=min(
                worksheet.max_row or 1,
                cls.SAMPLE_ROWS + 1,
            ),
            max_col=max_column,
            values_only=True,
        )

        for row_number, row in enumerate(
            iterator,
            start=2,
        ):

            row_data = {}

            for index in range(max_column):

                value = (
                    row[index]
                    if index < len(row)
                    else None
                )

                row_data[str(index + 1)] = (
                    cls._serialize_value(value)
                )

            rows.append(
                {
                    "row_number": row_number,
                    "values": row_data,
                }
            )

        return rows

    # ---------------------------------------------------------
    # Data type inference
    # ---------------------------------------------------------

    @classmethod
    def _infer_column_types(
        cls,
        headers: list[str],
        sample_rows: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:

        results = []

        for index, header in enumerate(headers):

            column_number = str(index + 1)

            observed_types = []

            for row in sample_rows:

                value = row["values"].get(
                    column_number
                )

                if value is None:
                    continue

                observed_types.append(
                    cls._detect_type(value)
                )

            inferred_type = cls._resolve_type(
                observed_types
            )

            results.append(
                {
                    "column": header,
                    "type": inferred_type,
                }
            )

        return results

    # ---------------------------------------------------------
    # Type detection
    # ---------------------------------------------------------

    @staticmethod
    def _detect_type(
        value: Any,
    ) -> str:

        if value is None:
            return "null"

        if isinstance(
            value,
            bool,
        ):
            return "boolean"

        if isinstance(
            value,
            datetime,
        ):
            return "datetime"

        if isinstance(
            value,
            date,
        ):
            return "date"

        if isinstance(
            value,
            (int, float, Decimal),
        ):
            return "number"

        if isinstance(
            value,
            str,
        ):
            return "string"

        return "unknown"

    # ---------------------------------------------------------
    # Resolve mixed types
    # ---------------------------------------------------------

    @staticmethod
    def _resolve_type(
        types: list[str],
    ) -> str:

        if not types:
            return "unknown"

        unique_types = set(types)

        if len(unique_types) == 1:
            return types[0]

        if unique_types.issubset(
            {"int", "float", "number"}
        ):
            return "number"

        return "mixed"

    # ---------------------------------------------------------
    # Missing values
    # ---------------------------------------------------------

    @classmethod
    def _calculate_sample_missing(
        cls,
        headers: list[str],
        sample_rows: list[dict[str, Any]],
    ) -> dict[str, int]:

        missing = {
            header: 0
            for header in headers
        }

        for row in sample_rows:

            values = row["values"]

            for index, header in enumerate(headers):

                value = values.get(
                    str(index + 1)
                )

                if value in (
                    None,
                    "",
                ):
                    missing[header] += 1

        return missing

    # ---------------------------------------------------------
    # JSON-safe value conversion
    # ---------------------------------------------------------

    @staticmethod
    def _serialize_value(
        value: Any,
    ) -> Any:

        if value is None:
            return None

        if isinstance(
            value,
            (datetime, date),
        ):
            return value.isoformat()

        if isinstance(
            value,
            Decimal,
        ):
            return float(value)

        return value