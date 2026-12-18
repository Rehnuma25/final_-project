
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Any
from uuid import uuid4

from fastapi import APIRouter

router = APIRouter(prefix="/security", tags=["Security Center"])

_events: list[dict[str, Any]] = []
_events_lock = Lock()
_security_score: float | None = None


def record_security_event(
    *,
    event_type: str,
    title: str,
    severity: str = "INFO",
    description: str = "",
    status: str = "DETECTED",
    request_id: str | None = None,
    details: str | None = None,
) -> dict[str, Any]:
    """Call only from actual detection or request-blocking logic."""
    event = {
        "id": str(uuid4()),
        "event_type": event_type.upper(),
        "title": title,
        "severity": severity.upper(),
        "description": description,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": status.upper(),
        "request_id": request_id,
        "details": details or description,
    }

    with _events_lock:
        _events.append(event)

    return event


def set_security_score_from_checks(score: float) -> None:
    """Use only with a score calculated from actual security checks."""
    global _security_score
    _security_score = max(0.0, min(100.0, float(score)))


@router.get("/dashboard")
def get_security_dashboard():
    now = datetime.now(timezone.utc)
    start = now - timedelta(hours=24)

    with _events_lock:
        all_events = list(_events)

    recent_events = []
    for event in all_events:
        try:
            timestamp = datetime.fromisoformat(
                event["timestamp"].replace("Z", "+00:00")
            )
            if timestamp >= start:
                recent_events.append(event)
        except (ValueError, TypeError, KeyError):
            continue

    recent_events.sort(key=lambda item: item["timestamp"], reverse=True)

    prompt_events = [
        event
        for event in recent_events
        if "PROMPT" in event["event_type"]
        or "PROMPT" in event["title"].upper()
    ]

    blocked_events = [
        event for event in recent_events
        if event["status"] == "BLOCKED"
    ]

    # Create 24 actual hourly buckets. Empty hours have zero counts.
    first_hour = start.replace(minute=0, second=0, microsecond=0)
    hourly = defaultdict(lambda: {"detected": 0, "blocked": 0})

    for i in range(24):
        label = (first_hour + timedelta(hours=i)).strftime("%H:%M")
        hourly[label]

    for event in recent_events:
        try:
            timestamp = datetime.fromisoformat(
                event["timestamp"].replace("Z", "+00:00")
            )
            label = timestamp.astimezone(timezone.utc).replace(
                minute=0, second=0, microsecond=0
            ).strftime("%H:%M")

            if event["status"] in {"DETECTED", "BLOCKED"}:
                hourly[label]["detected"] += 1

            if event["status"] == "BLOCKED":
                hourly[label]["blocked"] += 1
        except (ValueError, TypeError, KeyError):
            continue

    activity = []
    for i in range(24):
        label = (first_hour + timedelta(hours=i)).strftime("%H:%M")
        activity.append({
            "label": label,
            "detected": hourly[label]["detected"],
            "blocked": hourly[label]["blocked"],
        })

    threats_detected = sum(
        1 for event in recent_events
        if event["status"] in {"DETECTED", "BLOCKED"}
    )

    return {
        "threats_detected": threats_detected,
        "security_score": _security_score,
        # No real session tracker is connected yet, so report zero.
        "active_sessions": 0,
        "blocked_requests": len(blocked_events),
        "events": recent_events[:50],
        "prompt_injection_events": prompt_events[:20],
        "blocked_request_events": blocked_events[:50],
        "activity": activity,
        "generated_at": now.isoformat(),
    }
