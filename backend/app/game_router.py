"""API de campagne et téléphone simulé PIGHACK.

Le téléphone est une interface de jeu locale. Aucun numéro réel n'est appelé,
aucun SMS n'est envoyé et aucun OTP d'authentification n'est réutilisé ici.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import get_current_user
from app.game_content import CAMPAIGN_SLUG, CAMPAIGN_TITLE, RELAY_NUMBER, STEPS
from app.models import Challenge, Mission, MissionChallenge, MISSION_PUBLISHED, PhoneOtpIssue, PlayerGameState, PlayerPhone, PlayerPhoneEvent, Submission, User, utcnow
from app.mission_service import challenge_is_unlocked

router = APIRouter(prefix="/game", tags=["game"])

OTP_TTL = dt.timedelta(minutes=5)
OTP_MAX_ATTEMPTS = 5


class DialIn(BaseModel):
    number: str = Field(min_length=3, max_length=32)


class OtpRequestIn(BaseModel):
    purpose: str = Field(default="relay-verification", min_length=3, max_length=80)

    @field_validator("purpose")
    @classmethod
    def valid_purpose(cls, value: str) -> str:
        value = value.strip().lower()
        if not value.replace("-", "").replace("_", "").isalnum():
            raise ValueError("Usage OTP invalide.")
        return value


class OtpVerifyIn(BaseModel):
    issue_id: str = Field(min_length=36, max_length=36)
    code: str = Field(pattern=r"^\d{6}$")


def _phone_number(user_id: int) -> str:
    """Numéro de fiction Bénin stable et unique, conforme +229 01 XX XX XX XX."""
    tail = f"{10_000_000 + user_id:08d}"
    return f"+229 01 {tail[:2]} {tail[2:4]} {tail[4:6]} {tail[6:]}"


def _normalise_number(value: str) -> str:
    digits = "".join(char for char in value if char.isdigit())
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("229"):
        digits = digits[3:]
    if digits.startswith("01") and len(digits) == 10:
        return "+229 01 " + " ".join((digits[2:4], digits[4:6], digits[6:8], digits[8:10]))
    return ""


def _ensure_phone(db: Session, user: User) -> PlayerPhone:
    phone = db.query(PlayerPhone).filter(PlayerPhone.user_id == user.id).first()
    if phone:
        return phone
    phone = PlayerPhone(user_id=user.id, phone_number=_phone_number(user.id))
    db.add(phone)
    db.flush()
    return phone


def _ensure_state(db: Session, user: User) -> PlayerGameState:
    state = db.get(PlayerGameState, user.id)
    if state:
        return state
    state = PlayerGameState(user_id=user.id)
    db.add(state)
    db.flush()
    return state


def _solved_slugs(db: Session, user_id: int) -> set[str]:
    return {
        slug for (slug,) in db.query(Challenge.slug)
        .join(Submission, Submission.challenge_id == Challenge.id)
        .filter(Submission.user_id == user_id, Submission.correct.is_(True)).distinct().all()
    }


def _campaign_view(db: Session, user: User, state: PlayerGameState) -> tuple[list[dict], dict]:
    # Aucune trame n'est codée ici : toute la progression vient des missions
    # publiées par les admins et des soumissions correctes du joueur.
    mission = db.query(Mission).filter(Mission.status == MISSION_PUBLISHED).order_by(Mission.order_index, Mission.id).first()
    if not mission:
        active = {"key": "waiting", "title": "Aucune mission", "objective": "Aucune mission publiée.", "challenge_slug": None, "completed": False, "unlocked": False}
        return [], {**active, "call": "Le relais n’a encore aucune consigne à transmettre.", "gallery": {"name": "Galerie vide", "caption": "Aucun artefact", "data": ""}}
    solved = _solved_slugs(db, user.id)
    rows = db.query(MissionChallenge, Challenge).join(Challenge, Challenge.id == MissionChallenge.challenge_id).filter(MissionChallenge.mission_id == mission.id).order_by(MissionChallenge.order_index).all()
    steps = [{
        "key": challenge.slug, "title": challenge.title, "objective": mission.description or "Consultez le dossier sur le portail PIGHACK.",
        "challenge_slug": challenge.slug, "completed": challenge.slug in solved,
        "unlocked": challenge_is_unlocked(db, user, challenge.id),
        "simulator_url": f"pighack://mission/{mission.slug}?challenge={challenge.slug}",
    } for _link, challenge in rows]
    active = next((step for step in steps if step["unlocked"] and not step["completed"]), steps[-1] if steps else {"key": "waiting", "title": mission.title, "objective": "Mission en préparation.", "challenge_slug": None, "completed": False, "unlocked": False})
    return steps, {**active, "call": f"Consigne active : {active['objective']}", "gallery": {"name": "Dossier de mission", "caption": mission.title, "data": "Les artefacts seront ajoutés par les organisateurs."}}


def _otp_hash(issue_id: str, code: str) -> str:
    return hmac.new(settings.secret_key.encode(), f"{issue_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _utc(value: dt.datetime) -> dt.datetime:
    """Normalise les dates SQLite de développement (souvent sans tzinfo)."""
    return value.replace(tzinfo=dt.timezone.utc) if value.tzinfo is None else value.astimezone(dt.timezone.utc)


def _event_once(db: Session, user_id: int, key: str, event_type: str) -> None:
    if not db.query(PlayerPhoneEvent.id).filter(PlayerPhoneEvent.user_id == user_id, PlayerPhoneEvent.event_key == key).first():
        db.add(PlayerPhoneEvent(user_id=user_id, event_key=key, event_type=event_type))


@router.get("/session")
def game_session(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    phone = _ensure_phone(db, user)
    state = _ensure_state(db, user)
    steps, active = _campaign_view(db, user, state)
    db.commit()
    return {
        "revision": int(state.updated_at.timestamp()) if state.updated_at else 0,
        "campaign": {"slug": CAMPAIGN_SLUG, "title": CAMPAIGN_TITLE, "steps": steps, "active": active},
        "phone": {
            "owner": user.username, "player_id": f"PGH-{user.id:06d}", "number": phone.phone_number,
            "device_name": phone.device_name, "network": "PIGHACK Relay · sécurisé",
            "contacts": [{"name": "Relais PIGHACK", "number": RELAY_NUMBER, "kind": "operator"}],
            "messages": [
                {"id": "relay-welcome", "from": "Relais PIGHACK", "body": "Canal sécurisé initialisé. Composez le numéro du Relais pour recevoir la consigne active.", "kind": "system"},
                {"id": f"scene-{active['key']}", "from": "Relais PIGHACK", "body": active["call"], "kind": "mission"},
            ],
            "gallery": [active["gallery"]],
            "pending_otp": _pending_otp(db, user.id),
        },
    }


def _pending_otp(db: Session, user_id: int) -> dict | None:
    now = utcnow()
    issue = db.query(PhoneOtpIssue).filter(
        PhoneOtpIssue.user_id == user_id, PhoneOtpIssue.consumed_at.is_(None), PhoneOtpIssue.expires_at > now
    ).order_by(PhoneOtpIssue.created_at.desc()).first()
    if not issue:
        return None
    return {"issue_id": issue.id, "purpose": issue.purpose, "expires_at": issue.expires_at, "attempts_left": max(0, OTP_MAX_ATTEMPTS - issue.attempts)}


@router.post("/events/wifi-connected", status_code=status.HTTP_204_NO_CONTENT)
def wifi_connected(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    state = _ensure_state(db, user)
    if state.wifi_connected_at is None:
        state.wifi_connected_at = utcnow()
        _event_once(db, user.id, "wifi-connected", "wifi_connected")
        db.commit()


@router.post("/phone/dial")
def dial(payload: DialIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    phone = _ensure_phone(db, user)
    state = _ensure_state(db, user)
    _steps, active = _campaign_view(db, user, state)
    number = _normalise_number(payload.number)
    if not number:
        raise HTTPException(status_code=422, detail="Numéro béninois invalide. Utilisez +229 01 XX XX XX XX.")
    _event_once(db, user.id, f"dial:{number}", "dial")
    db.commit()
    if number == phone.phone_number:
        return {"status": "voicemail", "contact": "Votre messagerie", "number": number, "transcript": "Messagerie RELAY One. Aucun nouveau message vocal."}
    if number == RELAY_NUMBER:
        return {"status": "connected", "contact": "Relais PIGHACK", "number": number, "transcript": active["call"], "step": active["key"]}
    return {"status": "unavailable", "contact": "Inconnu", "number": number, "transcript": "Le numéro composé n’est pas attribué dans le réseau de simulation."}


@router.post("/phone/otp/request")
def request_otp(payload: OtpRequestIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    phone = _ensure_phone(db, user)
    now = utcnow()
    recent = db.query(PhoneOtpIssue).filter(
        PhoneOtpIssue.user_id == user.id, PhoneOtpIssue.purpose == payload.purpose,
        PhoneOtpIssue.created_at > now - dt.timedelta(seconds=30)
    ).first()
    if recent:
        raise HTTPException(status_code=429, detail="Patientez 30 secondes avant de demander un nouveau code.")
    issue_id = str(uuid.uuid4())
    code = f"{secrets.randbelow(1_000_000):06d}"
    issue = PhoneOtpIssue(id=issue_id, user_id=user.id, purpose=payload.purpose, code_hash=_otp_hash(issue_id, code), expires_at=now + OTP_TTL)
    db.add(issue)
    _event_once(db, user.id, f"otp:{issue_id}", "otp_issued")
    db.commit()
    # Le code ne vit jamais en base en clair. Il est remis une seule fois au
    # téléphone du joueur, comme un SMS fictif affiché par le renderer.
    return {"issue_id": issue_id, "code": code, "purpose": payload.purpose, "expires_at": issue.expires_at, "destination": phone.phone_number}


@router.post("/phone/otp/verify")
def verify_otp(payload: OtpVerifyIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    issue = db.get(PhoneOtpIssue, payload.issue_id)
    now = utcnow()
    if not issue or issue.user_id != user.id:
        raise HTTPException(status_code=404, detail="Demande OTP introuvable.")
    if issue.consumed_at is not None or _utc(issue.expires_at) <= now:
        raise HTTPException(status_code=400, detail="Ce code a expiré ou a déjà été utilisé.")
    if issue.attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Trop de tentatives pour ce code.")
    issue.attempts += 1
    valid = hmac.compare_digest(issue.code_hash, _otp_hash(issue.id, payload.code))
    if not valid:
        db.commit()
        raise HTTPException(status_code=400, detail="Code incorrect.")
    issue.consumed_at = now
    _event_once(db, user.id, f"otp-verified:{issue.id}", "otp_verified")
    db.commit()
    return {"verified": True, "purpose": issue.purpose, "message": "OTP de mission vérifié. La trace est enregistrée dans votre dossier."}
