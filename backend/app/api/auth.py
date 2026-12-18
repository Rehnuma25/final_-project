"""Authentication routes and dependencies for the Financial Investigation System.

This update preserves the original API endpoints and response fields while
hardening configuration, input validation, token validation, and role checks.
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Callable, Iterable

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.database.postgres import get_db
from app.models.user import User
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/auth", tags=["Authentication"])
security = HTTPBearer(auto_error=False)

# Keep the development fallback for local setup, but never allow it in production.
APP_ENV = os.getenv("APP_ENV", os.getenv("ENVIRONMENT", "development")).strip().lower()
_configured_secret = os.getenv("JWT_SECRET_KEY", "").strip()
if not _configured_secret:
    if APP_ENV in {"production", "prod"}:
        raise RuntimeError("JWT_SECRET_KEY must be configured in production.")
    SECRET_KEY = "dev-only-change-this-secret-key"
else:
    SECRET_KEY = _configured_secret

if APP_ENV in {"production", "prod"} and len(SECRET_KEY) < 32:
    raise RuntimeError("JWT_SECRET_KEY must contain at least 32 characters in production.")

ALGORITHM = "HS256"
try:
    ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
except ValueError as exc:
    raise RuntimeError("JWT_ACCESS_TOKEN_EXPIRE_MINUTES must be an integer.") from exc
if ACCESS_TOKEN_EXPIRE_MINUTES <= 0:
    raise RuntimeError("JWT_ACCESS_TOKEN_EXPIRE_MINUTES must be greater than zero.")


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


def _normalized_email(email: EmailStr | str) -> str:
    return str(email).strip().lower()


def hash_password(password: str) -> str:
    """Hash a password using bcrypt, respecting bcrypt's 72-byte limit."""
    password_bytes = password.encode("utf-8")
    if len(password_bytes) > 72:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must not exceed 72 UTF-8 bytes.",
        )
    return bcrypt.hashpw(password_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Safely verify a password; malformed stored hashes return False."""
    password_bytes = password.encode("utf-8")
    if len(password_bytes) > 72 or not password_hash:
        return False
    try:
        return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))
    except (ValueError, TypeError, UnicodeEncodeError):
        return False


def create_access_token(user_id: int, role: str) -> str:
    """Create a signed JWT. Authorization always uses the current DB user."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "role": str(role).lower(),
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the bearer token to an active, approved database user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject.isdigit():
            raise jwt.InvalidTokenError("Invalid token subject.")
        user_id = int(subject)
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if str(user.approval_status).upper() != "APPROVED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account approval is required.",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable:
    """Dependency factory for routes that require one of the given roles.

    Example: Depends(require_roles("admin", "manager"))
    Role is read from the database-backed User object, not trusted from the JWT.
    """
    normalized_roles = {role.strip().lower() for role in allowed_roles if role.strip()}
    if not normalized_roles:
        raise ValueError("At least one role must be provided.")

    def role_dependency(current_user: User = Depends(get_current_user)) -> User:
        current_role = str(current_user.role or "").strip().lower()
        if current_role not in normalized_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return current_user

    return role_dependency


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = _normalized_email(payload.email)
    full_name = payload.full_name.strip()
    if len(full_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Full name must contain at least 2 non-space characters.",
        )

    # bcrypt only uses the first 72 bytes; reject longer values rather than
    # silently treating different passwords as equivalent.
    if len(payload.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must not exceed 72 UTF-8 bytes.",
        )

    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered.",
        )

    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(payload.password),
        role="employee",
        requested_role="employee",
        approval_status="PENDING",
        is_active=False,
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
        record_audit_event(
            db=db,
            user=user,
            module="Authentication",
            action="Registration Request",
            details="New account submitted for Admin approval.",
            status="SUCCESS",
        )
    except Exception:
        db.rollback()
        raise

    return {
        "message": "Registration submitted. Waiting for Admin approval.",
        "user_id": user.id,
        "email": user.email,
        "approval_status": user.approval_status,
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = _normalized_email(payload.email)
    user = db.query(User).filter(User.email == email).first()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if str(user.approval_status).upper() == "PENDING":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your registration is pending Admin approval.",
        )
    if str(user.approval_status).upper() == "REJECTED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your registration request was rejected.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive.",
        )

    token = create_access_token(user_id=user.id, role=user.role)
    record_audit_event(
        db=db,
        user=user,
        module="Authentication",
        action="Login",
        details=f"{user.role} logged in successfully.",
        status="SUCCESS",
    )
    return {
        "message": "Login successful.",
        "access_token": token,
        "token_type": "bearer",
        "user_id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
    }


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Record logout activity.

    This endpoint preserves the original stateless JWT behavior: it records the
    event but does not revoke an already-issued token. Client should discard it.
    """
    record_audit_event(
        db=db,
        user=current_user,
        module="Authentication",
        action="Logout",
        details=f"{current_user.role} logged out successfully.",
        status="SUCCESS",
    )
    return {"message": "Logout recorded successfully."}
