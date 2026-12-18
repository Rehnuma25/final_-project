
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.postgres import get_db
from app.models.user import User
from app.api.auth import get_current_user
from app.services.audit_service import record_audit_event


router = APIRouter(
    prefix="/admin",
    tags=["Admin User Management"],
)


# ============================================================
# ADMIN ACCESS
# ============================================================

def require_admin(
    current_user: User = Depends(get_current_user),
) -> User:

    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only Admin can manage users.",
        )

    return current_user


# ============================================================
# ROLE UPDATE SCHEMA
# ============================================================

class RoleUpdateRequest(BaseModel):
    role: str


# ============================================================
# GET ALL USERS
# GET /admin/users
# ============================================================

@router.get("/users")
def get_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):

    users = (
        db.query(User)
        .filter(User.role != "admin")
        .order_by(User.id.asc())
        .all()
    )

    return {
        "users": [
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "role": user.role,
                "requested_role": user.requested_role,
                "approval_status": user.approval_status,
                "is_active": user.is_active,
                "created_at": (
                    user.created_at.isoformat()
                    if user.created_at else None
                ),
            }
            for user in users
        ]
    }


# ============================================================
# GET PENDING REGISTRATIONS
# GET /admin/registrations/pending
# ============================================================

@router.get("/registrations/pending")
def get_pending_registrations(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):

    users = (
        db.query(User)
        .filter(User.approval_status == "PENDING")
        .order_by(User.created_at.desc())
        .all()
    )

    return {
        "count": len(users),
        "requests": [
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "requested_role": user.requested_role,
                "approval_status": user.approval_status,
                "created_at": (
                    user.created_at.isoformat()
                    if user.created_at else None
                ),
            }
            for user in users
        ],
    }


# ============================================================
# UPDATE USER ROLE
# PATCH /admin/users/{user_id}/role
# ============================================================

@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):

    new_role = payload.role.strip().lower()

    allowed_roles = {
        "manager",
        "manager2",
        "employee",
    }

    if new_role not in allowed_roles:
        raise HTTPException(
            status_code=400,
            detail="Invalid role.",
        )

    user = db.query(User).filter(User.id == user_id).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found.",
        )

    if user.role == "admin":
        raise HTTPException(
            status_code=400,
            detail="Admin role cannot be changed here.",
        )

    old_role = user.role

    user.role = new_role
    user.requested_role = new_role

    try:
        db.commit()
        db.refresh(user)

        record_audit_event(
            db=db,
            user=admin,
            module="User Management",
            action="Role Updated",
            details=(
                f"Changed {user.email} role "
                f"from {old_role} to {new_role}."
            ),
            status="SUCCESS",
        )

    except Exception:
        db.rollback()
        raise

    return {
        "message": "User role updated successfully.",
        "user_id": user.id,
        "old_role": old_role,
        "new_role": user.role,
    }


# ============================================================
# APPROVE REGISTRATION
# POST /admin/registrations/{user_id}/approve
# ============================================================

@router.post("/registrations/{user_id}/approve")
def approve_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):

    user = db.query(User).filter(User.id == user_id).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="Registration request not found.",
        )

    if user.approval_status != "PENDING":
        raise HTTPException(
            status_code=400,
            detail="This registration is not pending.",
        )

    user.approval_status = "APPROVED"
    user.is_active = True
    user.approved_by = admin.id
    user.approved_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(user)

        record_audit_event(
            db=db,
            user=admin,
            module="User Management",
            action="Registration Approved",
            details=f"Approved registration for {user.email}.",
            status="SUCCESS",
        )

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Registration approved successfully.",
        "user_id": user.id,
        "approval_status": user.approval_status,
    }


# ============================================================
# REJECT REGISTRATION
# POST /admin/registrations/{user_id}/reject
# ============================================================

@router.post("/registrations/{user_id}/reject")
def reject_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):

    user = db.query(User).filter(User.id == user_id).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="Registration request not found.",
        )

    if user.approval_status != "PENDING":
        raise HTTPException(
            status_code=400,
            detail="This registration is not pending.",
        )

    user.approval_status = "REJECTED"
    user.is_active = False

    try:
        db.commit()
        db.refresh(user)

        record_audit_event(
            db=db,
            user=admin,
            module="User Management",
            action="Registration Rejected",
            details=f"Rejected registration for {user.email}.",
            status="SUCCESS",
        )

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Registration rejected.",
        "user_id": user.id,
        "approval_status": user.approval_status,
    }
