"""Lecture des missions publiées et de leur progression personnelle."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.mission_service import challenge_is_unlocked
from app.models import Challenge, MISSION_PUBLISHED, Mission, MissionChallenge, Submission, User

router = APIRouter(prefix="/missions", tags=["missions"])


def _out(db: Session, mission: Mission, user: User) -> dict:
    solved = {
        cid for (cid,) in db.query(Submission.challenge_id)
        .filter(Submission.user_id == user.id, Submission.correct.is_(True)).distinct().all()
    }
    entries = (
        db.query(MissionChallenge, Challenge)
        .join(Challenge, Challenge.id == MissionChallenge.challenge_id)
        .filter(MissionChallenge.mission_id == mission.id)
        .order_by(MissionChallenge.order_index)
        .all()
    )
    try:
        categories = json.loads(mission.categories_json)
    except json.JSONDecodeError:
        categories = []
    challenges = [
        {
            "slug": challenge.slug, "title": challenge.title, "order": link.order_index,
            "required": link.required, "solved": challenge.id in solved,
            "unlocked": challenge_is_unlocked(db, user, challenge.id),
        }
        for link, challenge in entries
    ]
    return {
        "slug": mission.slug, "title": mission.title, "author_name": mission.author_name,
        "categories": categories if isinstance(categories, list) else [], "description": mission.description,
        "challenges": challenges,
    }


@router.get("")
def list_missions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    missions = db.query(Mission).filter(Mission.status == MISSION_PUBLISHED).order_by(Mission.order_index, Mission.id).all()
    return [_out(db, mission, user) for mission in missions]


@router.get("/{slug}")
def mission_detail(slug: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    mission = db.query(Mission).filter(Mission.slug == slug, Mission.status == MISSION_PUBLISHED).first()
    if not mission:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    return _out(db, mission, user)
