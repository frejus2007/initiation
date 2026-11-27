"""Signalement auditable des tentatives d'accès à un agent IA.

L'identité est toujours déduite du JWT joueur : le client ne peut donc pas
attribuer l'événement à un autre participant.
"""
from __future__ import annotations

import datetime as dt
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import LogEntry, Notification, ROLE_ADMIN, STATUS_ACTIVE, User

router = APIRouter(prefix="/ai-policy", tags=["ai-policy"])


class AiPolicyEventIn(BaseModel):
    target: str = Field(min_length=4, max_length=2048)

    @field_validator("target")
    @classmethod
    def safe_target(cls, value: str) -> str:
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("URL de signalement invalide.")
        # Pas de chemin, de paramètres ni de fragments dans l'audit : l'admin
        # sait quel domaine a été demandé sans recevoir de données sensibles.
        return f"{parsed.scheme}://{parsed.hostname.lower()}"


@router.post("/events", status_code=status.HTTP_202_ACCEPTED)
def report_blocked_ai_access(
    payload: AiPolicyEventIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Journalise et notifie les administrateurs d'un blocage PIGHACK-AI-01."""
    target = payload.target
    now = dt.datetime.now(dt.timezone.utc)
    # Évite une avalanche d'alertes lorsqu'un navigateur recharge une même URL.
    cutoff = now - dt.timedelta(seconds=30)
    duplicate = (
        db.query(LogEntry.id)
        .filter(
            LogEntry.source == "ai-policy",
            LogEntry.actor == user.username,
            LogEntry.message == f"PIGHACK-AI-01 blocked {target}",
            LogEntry.created_at >= cutoff,
        )
        .first()
    )
    if duplicate:
        return {"accepted": True, "deduplicated": True}

    db.add(LogEntry(
        level="warning", source="ai-policy", actor=user.username,
        message=f"PIGHACK-AI-01 blocked {target}", created_at=now,
    ))
    message = f"{user.username} a tenté d’accéder à un service IA bloqué : {target}"
    for admin_id, in (
        db.query(User.id)
        .filter(User.role == ROLE_ADMIN, User.status == STATUS_ACTIVE)
        .all()
    ):
        db.add(Notification(
            user_id=admin_id, kind="warning", title="Alerte politique IA",
            message=message, link="/admin/logs", created_at=now,
        ))
    db.commit()
    return {"accepted": True, "deduplicated": False}
