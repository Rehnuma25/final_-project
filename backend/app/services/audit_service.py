from datetime import datetime, timezone
from typing import Any
from sqlalchemy.orm import Session
from app.models.audit_log import AuditLog

# DISPLAY NAME====================================

def get_display_name(role: str) -> str:

    role = (role or "").strip().lower()

    role_names = {
        "admin": "Admin",
        "manager": "Manager 1",
        "manager2": "Manager 2",
    }

    return role_names.get(
        role,
        role.replace("_", " ").title()
    )

# AUDIT EVENT LOGGER=======================================

def record_audit_event(
    db: Session,
    user,
    module: str,
    action: str,
    details: str = "",
    status: str = "SUCCESS",
):

    if user is None:
        raise ValueError("Authenticated user is required.")

    role = str(user.role).strip().lower()

    event = AuditLog(
        user_id=getattr(user, "id", None),
        username=(
            getattr(user, "email", None)
            or getattr(user, "username", "Unknown")
        ),
        display_name=get_display_name(role),
        role=role,
        module=module,
        action=action,
        details=details,
        status=status,
        created_at=datetime.now(timezone.utc),
    )

    try:
        db.add(event)
        db.commit()
        db.refresh(event)
        return event

    except Exception:
        db.rollback()
        raise

# INVESTIGATION AUDIT REPORT BUILDER=================================

class AuditService:

    @staticmethod
    def build_report(
        investigation_id: int,
        evidence: list[dict[str, Any]],
        verification: Any,
        risk: Any,
        human_review: Any,
    ) -> dict[str, Any]:

        report = {
            "investigation_id": investigation_id,

            "generated_at": datetime.now(
                timezone.utc
            ).isoformat(),

            "total_evidence_documents": len(evidence),

            "evidence": evidence,

            "verification": verification,

            "risk": risk,

            "human_review": human_review,

        }

        return report
