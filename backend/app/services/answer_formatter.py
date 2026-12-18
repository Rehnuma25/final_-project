import re

from typing import Any


NOT_FOUND = "Not found in the uploaded documents."


class AnswerFormatter:

    @staticmethod
    def format_money(
        value: Any,
        currency: str | None = None,
    ) -> str:

        if value is None:
            return NOT_FOUND

        try:
            formatted = f"{float(value):,.2f}"
        except (TypeError, ValueError):
            return str(value)

        if currency:
            return f"{currency} {formatted}"

        return formatted

    @classmethod
    def format_question(
        cls,
        question: str,
        analysis: dict[str, Any],
    ) -> str | None:

        q = (question or "").strip().lower()

        balances = analysis.get(
            "balances",
            {},
        )

        transaction_data = analysis.get(
            "transaction_analysis",
            {},
        )

        currency = balances.get("currency")

        # ==========================================
        # OPENING BALANCE
        # ==========================================

        if re.search(
            r"\b(opening|beginning)\s+balance\b",
            q,
        ):

            value = balances.get(
                "opening_balance"
            )

            answer = (
                "Opening Balance: "
                + cls.format_money(value, currency)
            )

            evidence = balances.get(
                "field_evidence",
                {},
            ).get(
                "opening_balance",
                {},
            )

            if evidence.get("text"):
                answer += (
                    "\nEvidence: "
                    + evidence["text"]
                )

            if analysis.get("source"):
                answer += (
                    "\nSource: "
                    + analysis["source"]
                )

            return answer

        # ==========================================
        # CLOSING BALANCE
        # ==========================================

        if re.search(
            r"\b(closing|ending)\s+balance\b",
            q,
        ):

            value = balances.get(
                "closing_balance"
            )

            answer = (
                "Closing Balance: "
                + cls.format_money(value, currency)
            )

            evidence = balances.get(
                "field_evidence",
                {},
            ).get(
                "closing_balance",
                {},
            )

            if evidence.get("text"):
                answer += (
                    "\nEvidence: "
                    + evidence["text"]
                )

            if analysis.get("source"):
                answer += (
                    "\nSource: "
                    + analysis["source"]
                )

            return answer

        # ==========================================
        # TRANSACTION COUNT
        # ==========================================

        count_question = re.search(
            r"\b(how many|number of|count of|"
            r"total)\b.*\btransactions?\b"
            r"|\btransaction count\b",
            q,
        )

        if count_question:

            count = transaction_data.get(
                "transaction_count",
                0,
            )

            status = transaction_data.get(
                "count_status"
            )

            if status == "not_detected":
                return (
                    "Transaction count: Not verified. "
                    "No transaction rows were detected."
                )

            return (
                f"Transaction rows detected: {count}\n"
                "Status: Candidate count; "
                "original statement verification required."
            )

        # ==========================================
        # TRANSACTION ID LOOKUP
        # ==========================================

        transaction_match = re.search(
            r"\b(?:TXN|TRX|REF|FT|UTR)"
            r"[-_ ]?[A-Z0-9]{3,}\b",
            question or "",
            re.IGNORECASE,
        )

        if transaction_match:

            target = (
                transaction_match.group(0)
                .upper()
                .replace("_", "-")
                .replace(" ", "-")
            )

            matches = []

            for transaction in transaction_data.get(
                "transactions",
                [],
            ):

                current_id = (
                    transaction.get("transaction_id")
                    or ""
                ).upper().replace("_", "-").replace(" ", "-")

                if current_id == target:
                    matches.append(transaction)

            if not matches:
                return (
                    f"{target}: {NOT_FOUND}"
                )

            return "\n".join(
                f"{target}: {item['description']}"
                for item in matches
            )

        return None