import os
import requests
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.auth import get_current_user
from app.database.postgres import get_db
from app.services import plan_service as ps

router = APIRouter(prefix="/billing", tags=["Billing"])

# demo = সাথে সাথে প্ল্যান চালু (টেস্ট), sandbox = SSLCommerz টেস্ট, live = আসল
BILLING_MODE = os.getenv("BILLING_MODE", "demo")
STORE_ID = os.getenv("SSLCZ_STORE_ID", "")
STORE_PASS = os.getenv("SSLCZ_STORE_PASS", "")
BACKEND_URL = os.getenv("BACKEND_URL", "http://127.0.0.1:8000")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")
GATEWAY = ("https://securepay.sslcommerz.com" if BILLING_MODE == "live"
           else "https://sandbox.sslcommerz.com")

# গেটওয়ের পেমেন্ট পেজে কোন অপশন দেখাবে। কোডগুলো SSLCommerz ডকুমেন্টেশন
# (multi_card_name তালিকা) থেকে মিলিয়ে নিন। খালি = সব অপশন দেখাবে।
METHODS: dict[str, str] = {
    "credit_card": "visa,mastercard,city_amex",
    "debit_card": "visa,mastercard",
    "merchant_card": "",
    "bkash": "bkash",
    "nagad": "nagad",
    "rocket": "dbblmobilebanking",
    "upay": "upay",
}


class CheckoutRequest(BaseModel):
    plan_id: str
    full_name: str
    method: str
    email: str | None = None
    phone: str | None = None


@router.get("/plans")
def list_plans():
    return {"plans": [ps.PLANS[k] for k in ("go", "plus", "premium")]}


@router.get("/usage")
def my_usage(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return ps.get_usage(db, current_user)


@router.post("/checkout")
def checkout(payload: CheckoutRequest,
             db: Session = Depends(get_db),
             current_user=Depends(get_current_user)):
    plan = ps.PLANS.get(payload.plan_id)
    if not plan or plan["price"] <= 0:
        raise HTTPException(400, "Invalid plan.")
    if payload.method not in METHODS:
        raise HTTPException(400, "Invalid payment method.")
    if not payload.full_name.strip():
        raise HTTPException(400, "Full name is required.")

    ref = ps.create_transaction(db, int(current_user.id), plan,
                                payload.method, payload.method, BILLING_MODE)

    # ---- DEMO: গেটওয়ে ছাড়াই প্ল্যান চালু ----
    if BILLING_MODE == "demo":
        ps.mark_transaction(db, ref, "paid")
        ps.activate_plan(db, int(current_user.id), plan["id"])
        return {"mode": "demo", "reference": ref,
                "redirect_url": f"{FRONTEND_URL}/pricing?payment=success"}

    # ---- SSLCommerz ----
    if not STORE_ID or not STORE_PASS:
        raise HTTPException(500, "Payment gateway is not configured.")

    body = {
        "store_id": STORE_ID, "store_passwd": STORE_PASS,
        "total_amount": plan["price"], "currency": "BDT", "tran_id": ref,
        "success_url": f"{BACKEND_URL}/billing/success",
        "fail_url": f"{BACKEND_URL}/billing/fail",
        "cancel_url": f"{BACKEND_URL}/billing/cancel",
        "ipn_url": f"{BACKEND_URL}/billing/ipn",
        "cus_name": payload.full_name.strip(),
        "cus_email": payload.email or getattr(current_user, "email", None) or "user@example.com",
        "cus_phone": payload.phone or "01700000000",
        "cus_add1": "Dhaka", "cus_city": "Dhaka", "cus_country": "Bangladesh",
        "shipping_method": "NO", "product_name": f"{plan['name']} plan",
        "product_category": "Subscription", "product_profile": "non-physical-goods",
    }
    if METHODS[payload.method]:
        body["multi_card_name"] = METHODS[payload.method]

    try:
        data = requests.post(f"{GATEWAY}/gwprocess/v4/api.php", data=body, timeout=30).json()
    except Exception:
        ps.mark_transaction(db, ref, "failed")
        raise HTTPException(502, "Could not reach the payment gateway.")

    if data.get("status") != "SUCCESS" or not data.get("GatewayPageURL"):
        ps.mark_transaction(db, ref, "failed")
        raise HTTPException(502, data.get("failedreason") or "Gateway rejected the request.")

    return {"mode": BILLING_MODE, "reference": ref, "redirect_url": data["GatewayPageURL"]}


# ---------- গেটওয়ে থেকে ফেরত আসা কল ----------

def _finalize(db: Session, ref: str | None, val_id: str | None) -> bool:
    if not ref:
        return False
    tx = ps.get_transaction(db, ref)
    if tx is None:
        return False
    if tx["status"] == "paid":
        return True
    if not val_id:
        return False
    try:
        r = requests.get(
            f"{GATEWAY}/validator/api/validationserverAPI.php",
            params={"val_id": val_id, "store_id": STORE_ID,
                    "store_passwd": STORE_PASS, "format": "json"},
            timeout=30,
        ).json()
    except Exception:
        return False
    valid = (r.get("status") in {"VALID", "VALIDATED"}
             and r.get("tran_id") == ref
             and abs(float(r.get("amount", 0)) - float(tx["amount"])) < 0.01)
    if not valid:
        ps.mark_transaction(db, ref, "failed")
        return False
    ps.mark_transaction(db, ref, "paid")
    ps.activate_plan(db, int(tx["user_id"]), tx["plan_id"])
    return True


async def _data(request: Request) -> dict:
    return dict(await request.form()) if request.method == "POST" else dict(request.query_params)


@router.api_route("/success", methods=["GET", "POST"])
async def payment_success(request: Request, db: Session = Depends(get_db)):
    d = await _data(request)
    ok = await run_in_threadpool(_finalize, db, d.get("tran_id"), d.get("val_id"))
    return RedirectResponse(f"{FRONTEND_URL}/pricing?payment={'success' if ok else 'failed'}",
                            status_code=303)


@router.api_route("/fail", methods=["GET", "POST"])
async def payment_fail(request: Request, db: Session = Depends(get_db)):
    d = await _data(request)
    if d.get("tran_id"):
        ps.mark_transaction(db, d["tran_id"], "failed")
    return RedirectResponse(f"{FRONTEND_URL}/pricing?payment=failed", status_code=303)


@router.api_route("/cancel", methods=["GET", "POST"])
async def payment_cancel(request: Request, db: Session = Depends(get_db)):
    d = await _data(request)
    if d.get("tran_id"):
        ps.mark_transaction(db, d["tran_id"], "cancelled")
    return RedirectResponse(f"{FRONTEND_URL}/pricing?payment=cancelled", status_code=303)


@router.post("/ipn")
async def payment_ipn(request: Request, db: Session = Depends(get_db)):
    d = await _data(request)
    ok = await run_in_threadpool(_finalize, db, d.get("tran_id"), d.get("val_id"))
    return {"ok": ok}