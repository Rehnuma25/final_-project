from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.postgres import get_db
from app.models.user import User
from app.schemas.registration import RegistrationCreate
from app.services.registration_service import (create_registration_request)
from app.api.auth import get_current_user


router = APIRouter(
    prefix="/registration",
    tags=["Registration Approval"]
)


# =====================================
# 1. PUBLIC REGISTRATION REQUEST
# =====================================

@router.post("/register")
def register_user(
    data: RegistrationCreate,
    db: Session = Depends(get_db)
):

    user = create_registration_request(
        db=db,
        full_name=data.full_name,
        email=data.email,
        password=data.password
    )

    return {
        "success": True,
        "message": "Registration request submitted successfully. Please wait for admin approval.",
        "email": user.email,
        "status": user.registration_status
    }


# =====================================
# ADMIN AUTHORIZATION
# =====================================

def verify_admin(
    current_user=Depends(get_current_user)
):

    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only Admin can manage registration requests."
        )

    return current_user


# =====================================
# 2. GET PENDING REQUESTS
# =====================================

@router.get("/admin/pending")
def get_pending_requests(
    db: Session = Depends(get_db),
    admin=Depends(verify_admin)
):

    requests = (
        db.query(User)
        .filter(User.registration_status == "pending")
        .order_by(User.user_id.desc())
        .all()
    )

    return [
        {
            "user_id": user.user_id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "status": user.registration_status
        }
        for user in requests
    ]


# =====================================
# 3. APPROVE REQUEST
# =====================================

@router.put("/admin/{user_id}/approve")
def approve_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(verify_admin)
):

    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="Registration request not found."
        )

    if user.registration_status != "pending":
        raise HTTPException(
            status_code=409,
            detail="This request is not pending."
        )

    user.registration_status = "approved"
    user.is_active = True

    db.commit()

    return {
        "success": True,
        "message": "Registration approved successfully.",
        "email": user.email,
        "status": "approved"
    }


# =====================================
# 4. REJECT REQUEST
# =====================================

@router.put("/admin/{user_id}/reject")
def reject_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin=Depends(verify_admin)
):

    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="Registration request not found."
        )

    if user.registration_status != "pending":
        raise HTTPException(
            status_code=409,
            detail="This request is not pending."
        )

    user.registration_status = "rejected"
    user.is_active = False

    db.commit()

    return {
        "success": True,
        "message": "Registration rejected successfully.",
        "email": user.email,
        "status": "rejected"
    }