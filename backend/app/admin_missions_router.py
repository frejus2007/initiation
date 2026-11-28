"""Administration des missions, de leurs flags dynamiques et dépendances."""
from __future__ import annotations

import json
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_admin
from app.models import Challenge, LogEntry, Mission, MissionChallenge, MissionFlagPolicy, MISSION_DRAFT, MISSION_PUBLISHED, MISSION_FLAG_UNIQUE_HMAC, MISSION_FLAG_WIFI_HMAC, User

router = APIRouter(prefix="/admin/missions", tags=["admin-missions"])


class MissionIn(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    slug: str = Field(min_length=2, max_length=120)
    author_name: str = Field(min_length=1, max_length=80)
    categories: list[str] = Field(default_factory=list, max_length=8)
    status: str = Field(default=MISSION_DRAFT, pattern="^(draft|published)$")
    points: int = Field(default=100, ge=0, le=100000)
    flag_mode: str = Field(default=MISSION_FLAG_UNIQUE_HMAC, pattern="^(unique_hmac|wifi_hmac)$")
    flag_format: str = Field(default="PGH{...}", max_length=100)

    @field_validator("slug")
    @classmethod
    def safe_slug(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,119}", value):
            raise ValueError("Slug de mission invalide.")
        return value


class MissionChallengeIn(BaseModel):
    challenge_id: int = Field(gt=0)
    order_index: int = Field(ge=1)
    required: bool = True


def out(db: Session, mission: Mission) -> dict:
    policy = db.get(MissionFlagPolicy, mission.id)
    links = db.query(MissionChallenge, Challenge).join(Challenge, Challenge.id == MissionChallenge.challenge_id).filter(MissionChallenge.mission_id == mission.id).order_by(MissionChallenge.order_index).all()
    return {"id": mission.id, "slug": mission.slug, "title": mission.title, "author_name": mission.author_name, "categories": json.loads(mission.categories_json), "status": mission.status, "points": policy.points if policy else 0, "flag_mode": policy.mode if policy else "", "flag_format": policy.flag_format if policy else "", "challenges": [{"id": c.id, "title": c.title, "slug": c.slug, "order_index": link.order_index, "required": link.required} for link,c in links]}


@router.get("")
def list_missions(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    return [out(db, m) for m in db.query(Mission).order_by(Mission.order_index, Mission.id).all()]


@router.post("")
def create(payload: MissionIn, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    if db.query(Mission).filter(Mission.slug == payload.slug).first():
        raise HTTPException(status_code=400, detail="Ce slug de mission existe déjà.")
    mission = Mission(slug=payload.slug, title=payload.title.strip(), author_name=payload.author_name.strip(), categories_json=json.dumps([x.strip() for x in payload.categories if x.strip()]), status=payload.status, created_by=admin.id)
    db.add(mission); db.flush()
    db.add(MissionFlagPolicy(mission_id=mission.id, mode=payload.flag_mode, flag_format=payload.flag_format, points=payload.points))
    db.add(LogEntry(source="missions", actor=admin.username, message=f"Mission créée : {mission.slug}"))
    db.commit(); return out(db, mission)


@router.post("/{mission_id}/challenges")
def attach(mission_id: int, payload: MissionChallengeIn, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    mission = db.get(Mission, mission_id); challenge = db.get(Challenge, payload.challenge_id)
    if not mission or not challenge: raise HTTPException(status_code=404, detail="Mission ou challenge introuvable.")
    if db.query(MissionChallenge).filter(MissionChallenge.mission_id == mission_id, MissionChallenge.challenge_id == challenge.id).first(): raise HTTPException(status_code=400, detail="Challenge déjà rattaché.")
    if db.query(MissionChallenge).filter(MissionChallenge.mission_id == mission_id, MissionChallenge.order_index == payload.order_index).first(): raise HTTPException(status_code=400, detail="Cet ordre est déjà utilisé.")
    db.add(MissionChallenge(mission_id=mission_id, challenge_id=challenge.id, order_index=payload.order_index, required=payload.required)); db.add(LogEntry(source="missions", actor=admin.username, message=f"Challenge {challenge.slug} rattaché à {mission.slug}")); db.commit(); return out(db, mission)
