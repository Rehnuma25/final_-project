from typing import Any


class HumanReviewService:

    @staticmethod
    def decide(
        verification: dict[str, Any],
        risk: dict[str, Any],
    ) -> dict[str, Any]:

        reasons = []

        if verification.get(
            "status"
        ) != "VERIFIED":

            reasons.append(
                "Evidence could not be fully verified."
            )

        if verification.get(
            "conflicts"
        ):

            reasons.append(
                "Conflicting evidence detected."
            )

        if verification.get(
            "confidence",
            0,
        ) < 0.70:

            reasons.append(
                "Evidence confidence is below "
                "the automatic verification threshold."
            )

        if risk.get(
            "risk_score",
            0,
        ) >= 70:

            reasons.append(
                "Risk score is HIGH."
            )

        required = bool(reasons)

        if required:

            message = (
                "Human review is required. "
                "The system cannot fully verify "
                "the available evidence."
            )

        else:

            message = (
                "Automatic verification completed. "
                "No human review is currently required."
            )

        return {
            "required": required,
            "message": message,
            "reasons": reasons,
        }