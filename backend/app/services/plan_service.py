from __future__ import annotations
import uuid
from datetime import datetime, timedelta
from datetime import datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.investigation import Investigation

FREE_DOCUMENT_LIMIT = 8

# doc_limit None = unlimited. Change prices and limits here.
PLANS: dict[str, dict[str, Any]] = {
    "free": {
        "id": "free", "name": "Free", "price": 0, "days": 0,
        "doc_limit": FREE_DOCUMENT_LIMIT,
        "tagline": "Get started",
        "features": ["Up to 8 documents", "AI document chat", "Basic evidence & risk scores"],
    },
    "go": {
        "id": "go", "name": "Go", "price": 199, "days": 30,
        "doc_limit": 2,
        "tagline": "For individuals",
        "features": [
            "2 documents per purchase", "AI document chat with citations",
            "Evidence & risk scoring", "PDF / DOCX / Excel reports",
        ],
    },
    "plus": {
        "id": "plus", "name": "Plus", "price": 499, "days": 30,
        "doc_limit": 2,
        "tagline": "For small teams", "popular": True,
        "features": [
            "2 documents per purchase", "Everything in Go",
            "Human review workflow", "Priority processing",
            "Analytics dashboard",
        ],
    },
    "premium": {
        "id": "premium", "name": "Premium", "price": 999, "days": 30,
        "doc_limit": 3,
        "tagline": "For organizations",
        "features": [
            "3 documents per purchase", "Everything in Plus",
            "Admin audit logs", "Dedicated support",
        ],
    },
}

_TABLES_READY = False


def ensure_billing_tables(db: Session) -> None:
    global _TABLES_READY
    if _TABLES_READY:
        return
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS user_subscriptions (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL,
            plan_id VARCHAR(30) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS payment_transactions (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL,
            plan_id VARCHAR(30) NOT NULL,
            amount NUMERIC(10,2) NOT NULL,
            currency VARCHAR(5) NOT NULL DEFAULT 'BDT',
            method VARCHAR(20) NOT NULL,
            instrument VARCHAR(40) NULL,
            reference VARCHAR(64) NOT NULL,
            status VARCHAR(20) NOT NULL,
            mode VARCHAR(10) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.execute(text(
        "ALTER TABLE user_subscriptions "
        "ADD COLUMN IF NOT EXISTS doc_baseline INTEGER NOT NULL DEFAULT 0"
    ))
    db.commit()
    _TABLES_READY = True


def is_admin(user: Any) -> bool:
    role = str(getattr(user, "role", "") or "").strip().lower()
    return role in {"admin", "administrator"}


def count_user_documents(db: Session, user_id: int) -> int:
    return int(
        db.query(Document.id)
        .join(Investigation, Document.investigation_id == Investigation.id)
        .filter(Investigation.created_by == user_id)
        .count()
    )


def get_active_plan(db: Session, user_id: int) -> tuple[dict[str, Any], datetime | None]:
    ensure_billing_tables(db)
    row = db.execute(
        text("""
            SELECT plan_id, expires_at FROM user_subscriptions
            WHERE user_id = :uid AND status = 'active' AND expires_at > :now
            ORDER BY expires_at DESC LIMIT 1
        """),
        {"uid": user_id, "now": datetime.utcnow()},
    ).first()

    if row and row[0] in PLANS:
        return PLANS[row[0]], row[1]
    return PLANS["free"], None


def get_usage(db: Session, user: Any) -> dict[str, Any]:
    plan, expires_at = get_active_plan(db, int(user.id))
    used = count_user_documents(db, int(user.id))
    limit = None if is_admin(user) else plan["doc_limit"]

    return {
        "plan_id": plan["id"],
        "plan_name": plan["name"],
        "used": used,
        "limit": limit,
        "unlimited": limit is None,
        "remaining": None if limit is None else max(limit - used, 0),
        "limit_reached": limit is not None and used >= limit,
        "expires_at": expires_at.isoformat() if expires_at else None,
    }


def enforce_document_limit(db: Session, user: Any, incoming: int = 0) -> None:
    """
    incoming = 0 : creating a chat (blocked once the limit is reached)
    incoming = N : uploading N files (blocked if used + N would pass the limit)
    """
    usage = get_usage(db, user)
    limit = usage["limit"]
    if limit is None:
        return

    used = usage["used"]
    blocked = used >= limit if incoming == 0 else used + incoming > limit
    if not blocked:
        return

    
    plan_name = usage["plan_name"]
    if plan_name == "Free":
        msg = (f"You have used {used} of {limit} documents on the Free plan. "
               "Please upgrade to continue.")
    else:
        msg = (f"Your {plan_name} plan quota is finished ({used} of {limit} documents used"
               f"{'' if incoming == 0 else f', and you tried to upload {incoming} more'}). "
               "Please buy a plan again to continue.")

    raise HTTPException(
        status_code=402,
        detail={
            "code": "LIMIT_REACHED",
            "message": msg,
            "used": used,
            "limit": limit,
            "plan": plan_name,
            "upgrade_url": "/pricing",
        },
    )
    
    
def create_transaction(db: Session, user_id: int, plan: dict, method: str,
                       instrument: str | None, mode: str) -> str:
    ensure_billing_tables(db)
    reference = "TXN" + uuid.uuid4().hex[:16].upper()
    db.execute(text("""
        INSERT INTO payment_transactions
            (user_id, plan_id, amount, currency, method, instrument, reference, status, mode)
        VALUES (:u, :p, :a, 'BDT', :m, :i, :r, 'pending', :mode)
    """), {"u": user_id, "p": plan["id"], "a": plan["price"], "m": method,
           "i": instrument, "r": reference, "mode": mode})
    db.commit()
    return reference


def get_transaction(db: Session, reference: str) -> dict | None:
    ensure_billing_tables(db)
    row = db.execute(
        text("SELECT * FROM payment_transactions WHERE reference = :r"),
        {"r": reference},
    ).mappings().first()
    return dict(row) if row else None


def mark_transaction(db: Session, reference: str, status: str) -> None:
    db.execute(text("UPDATE payment_transactions SET status = :s WHERE reference = :r"),
               {"s": status, "r": reference})
    db.commit()


def activate_plan(db: Session, user_id: int, plan_id: str) -> None:
    plan = PLANS[plan_id]
    ensure_billing_tables(db)
    baseline = count_user_documents(db, user_id)   # এখান থেকে নতুন গণনা শুরু
    db.execute(text("UPDATE user_subscriptions SET status='replaced' "
                    "WHERE user_id = :u AND status = 'active'"), {"u": user_id})
    db.execute(text("""
        INSERT INTO user_subscriptions (user_id, plan_id, status, expires_at, doc_baseline)
        VALUES (:u, :p, 'active', :e, :b)
    """), {"u": user_id, "p": plan_id, "b": baseline,
           "e": datetime.utcnow() + timedelta(days=plan["days"])})
    db.commit()   