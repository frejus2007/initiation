"""Routeur paramètres — réglages de la plateforme (publics et administrables).

Routes publiques :
* GET /api/settings            → challenges_open, registrations_open, etc.

Routes admin :
* PUT /api/settings            → modifier ces réglages
"""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_admin
from app.models import Setting, User
from app.schemas import SettingsOut, SettingsUpdate

router = APIRouter(prefix="/settings", tags=["settings"])

# Valeurs par défaut si la clé n'a jamais été écrite en base.
DEFAULTS = {
    "challenges_open": "true",
    "registrations_open": "true",
    "scoreboard_public": "true",
    "countdown_target": "",
    "site_title": "PIGHACK",
    "site_subtitle": "Compétition CTF — Pigier Bénin",
}


def _get(db: Session, key: str) -> str:
    row = db.query(Setting).filter(Setting.key == key).first()
    return row.value if row else DEFAULTS.get(key, "")


def _as_bool(value: str) -> bool:
    return value.strip().lower() in ("1", "true", "yes", "on")


def _read(db: Session) -> SettingsOut:
    raw_countdown = _get(db, "countdown_target")
    countdown = None
    if raw_countdown:
        try:
            countdown = dt.datetime.fromisoformat(raw_countdown)
        except ValueError:
            countdown = None
    return SettingsOut(
        challenges_open=_as_bool(_get(db, "challenges_open")),
        registrations_open=_as_bool(_get(db, "registrations_open")),
        scoreboard_public=_as_bool(_get(db, "scoreboard_public")),
        countdown_target=countdown,
        site_title=_get(db, "site_title"),
        site_subtitle=_get(db, "site_subtitle"),
    )


@router.get("", response_model=SettingsOut)
def public_settings(db: Session = Depends(get_db)):
    return _read(db)


@router.put("", response_model=SettingsOut)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        if value is None:
            continue
        stored = value if isinstance(value, str) else (
            value.isoformat() if isinstance(value, dt.datetime) else str(value).lower()
        )
        row = db.query(Setting).filter(Setting.key == key).first()
        if row:
            row.value = stored
        else:
            db.add(Setting(key=key, value=stored))
    db.commit()
    return _read(db)