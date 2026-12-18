from app.api.auth import get_current_user
from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_

from app.database.postgres import get_db
from app.models.audit_log import AuditLog

# তোমার existing authentication function ব্যবহার করবে।
# Import path তোমার auth.py অনুযায়ী মিলিয়ে নিও।
from app.api.auth import get_current_user


router = APIRouter(
    prefix="/audit-logs",
    tags=["Admin Audit Logs"],
)


@router.get("/dashboard")
def get_audit_dashboard(
    search: str = Query(default=""),
    role: str = Query(default=""),
    module: str = Query(default=""),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    # ADMIN ONLY
    current_role = str(current_user.role).strip().lower()

    if current_role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only Admin can access Audit Logs.",
        )

    query = db.query(AuditLog)

    # Filter by account role
    if role:
        query = query.filter(AuditLog.role == role.lower())

    # Filter by module
    if module:
        query = query.filter(AuditLog.module == module)

    # Search user, action and details
    if search:
        term = f"%{search}%"

        query = query.filter(
            or_(
                AuditLog.username.ilike(term),
                AuditLog.display_name.ilike(term),
                AuditLog.module.ilike(term),
                AuditLog.action.ilike(term),
                AuditLog.details.ilike(term),
            )
        )

    total_events = query.count()

    successful_actions = query.filter(
        AuditLog.status == "SUCCESS"
    ).count()

    failed_actions = query.filter(
        AuditLog.status == "FAILED"
    ).count()

    unique_users = (
        query.with_entities(
            func.count(func.distinct(AuditLog.user_id))
        ).scalar() or 0
    )

    events = (
        query.order_by(desc(AuditLog.created_at))
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "total_events": total_events,
        "successful_actions": successful_actions,
        "failed_actions": failed_actions,
        "unique_users": unique_users,
        "events": [
            {
                "id": event.id,
                "user_id": event.user_id,
                "username": event.username,
                "display_name": event.display_name,
                "role": event.role,
                "module": event.module,
                "action": event.action,
                "details": event.details,
                "status": event.status,
                "timestamp": (
                    event.created_at.isoformat()
                    if event.created_at else None
                ),
            }
            for event in events
        ],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
