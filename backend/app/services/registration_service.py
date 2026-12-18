from sqlalchemy.orm import Session
from fastapi import HTTPException
from passlib.context import CryptContext

from app.models.user import User

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def create_registration_request(
    db: Session,
    full_name: str,
    email: str,
    password: str
):

    email = email.lower().strip()

    existing_user = (
        db.query(User)
        .filter(User.email == email)
        .first()
    )

    hashed_password = hash_password(password)

    # NEW USER
    if not existing_user:

        new_user = User(
            full_name=full_name,
            email=email,
            password_hash=hashed_password,
            role="manager",
            registration_status="pending",
            is_active=False
        )

        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        return new_user

    # ALREADY APPROVED
    if existing_user.registration_status == "approved":
        raise HTTPException(
            status_code=409,
            detail="This email is already registered."
        )

    # REQUEST ALREADY PENDING
    if existing_user.registration_status == "pending":
        raise HTTPException(
            status_code=409,
            detail="Your registration request is already under review."
        )

    # REJECTED USER APPLIES AGAIN
    if existing_user.registration_status == "rejected":

        existing_user.full_name = full_name
        existing_user.password_hash = hashed_password
        existing_user.registration_status = "pending"
        existing_user.is_active = False

        db.commit()
        db.refresh(existing_user)

        return existing_user