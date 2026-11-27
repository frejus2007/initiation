"""Émission de tickets très courts pour les stations terminal PIGHACK."""
from __future__ import annotations

import datetime as dt
import re
import secrets

import jwt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.config import settings
from app.deps import get_current_user
from app.models import User

router = APIRouter(prefix="/terminal", tags=["terminal"])
_SAFE_TEAM = re.compile(r"^[A-Za-z0-9_-]{1,50}$")


class TerminalTicketIn(BaseModel):
    team: str = Field(min_length=1, max_length=50)

    @field_validator("team")
    @classmethod
    def safe_team(cls, value: str) -> str:
        value = value.strip()
        if not _SAFE_TEAM.fullmatch(value):
            raise ValueError("Nom d'équipe invalide.")
        return value


@router.post("/ticket")
def issue_terminal_ticket(payload: TerminalTicketIn, user: User = Depends(get_current_user)):
    """Retourne un JWT à usage de connexion, valable une minute.

    Le gateway ne fait confiance ni au pseudo ni à l'équipe présents dans une
    URL client : il utilise exclusivement les claims signés ici.
    """
    if len(settings.terminal_ticket_secret.encode("utf-8")) < 32:
        raise HTTPException(status_code=503, detail="Service terminal non configuré.")
    now = dt.datetime.now(dt.timezone.utc)
    ticket = jwt.encode(
        {
            "sub": str(user.id),
            "username": user.username,
            "team": payload.team,
            "aud": "pighack-terminal",
            "iss": "pighack-api",
            "iat": int(now.timestamp()),
            "exp": int((now + dt.timedelta(minutes=1)).timestamp()),
            "jti": secrets.token_urlsafe(18),
        },
        settings.terminal_ticket_secret,
        algorithm="HS256",
    )
    return {"ticket": ticket, "expires_in": 60, "username": user.username, "team": payload.team}
