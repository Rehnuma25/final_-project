from typing import Any

import pandas as pd


class QualityService:
    """
    Service for analyzing tabular data quality.

    Calculates:
    - Total rows
    - Total columns
    - Missing cells
    - Duplicate rows
    - Missing values by column
    - Missing-value ratio
    - Duplicate-row ratio
    - Overall quality score
    """

    @staticmethod
    def analyze_dataframe(
        dataframe: pd.DataFrame,
    ) -> dict[str, Any]:

        # ============================================================
        # BASIC DATASET INFORMATION
        # ============================================================

        rows = len(dataframe)

        columns = len(dataframe.columns)

        # ============================================================
        # MISSING VALUES
        # ============================================================

        missing_by_column = {
            str(column): int(count)
            for column, count in (
                dataframe.isna()
                .sum()
                .items()
            )
            if count > 0
        }

        missing_cells = int(
            dataframe.isna()
            .sum()
            .sum()
        )

        # ============================================================
        # DUPLICATE ROWS
        # ============================================================

        duplicate_rows = int(
            dataframe.duplicated()
            .sum()
        )

        # ============================================================
        # TOTAL CELLS
        # ============================================================

        total_cells = rows * columns

        # ============================================================
        # MISSING RATIO
        # ============================================================

        if total_cells > 0:
            missing_ratio = (
                missing_cells / total_cells
            )
        else:
            missing_ratio = 0.0

        # ============================================================
        # DUPLICATE RATIO
        # ============================================================

        if rows > 0:
            duplicate_ratio = (
                duplicate_rows / rows
            )
        else:
            duplicate_ratio = 0.0

        # ============================================================
        # QUALITY SCORE
        #
        # Starting score = 100
        #
        # Missing data penalty:
        # Maximum contribution = 40 points
        #
        # Duplicate data penalty:
        # Maximum contribution = 30 points
        # ============================================================

        quality_score = 100.0

        quality_score -= (
            missing_ratio * 40.0
        )

        quality_score -= (
            duplicate_ratio * 30.0
        )

        # Keep score between 0 and 100
        quality_score = max(
            0.0,
            min(
                100.0,
                quality_score,
            ),
        )

        # ============================================================
        # FINAL RESULT
        # ============================================================

        return {
            "rows": rows,
            "columns": columns,

            "missing_cells": missing_cells,

            "duplicate_rows": duplicate_rows,

            "missing_ratio": round(
                missing_ratio,
                6,
            ),

            "duplicate_ratio": round(
                duplicate_ratio,
                6,
            ),

            "missing_by_column": (
                missing_by_column
            ),

            "quality_score": round(
                quality_score,
                2,
            ),
        }