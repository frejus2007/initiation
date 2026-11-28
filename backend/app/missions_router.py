"""Lecture des missions publiées et de leur progression personnelle."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.mission_service import challenge_is_unlocked
from app.mission_flags import matches
from app.models import Challenge, MISSION_PUBLISHED, Mission, MissionChallenge, MissionFlagPolicy, MissionSubmission, Submission, User

router = APIRouter(prefix="/missions", tags=["missions"])


class MissionSubmitIn(BaseModel):
    flag: str = Field(min_length=1, max_length=255)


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
    policy = db.get(MissionFlagPolicy, mission.id)
    solved_mission = db.query(MissionSubmission.id).filter(MissionSubmission.mission_id == mission.id, MissionSubmission.user_id == user.id, MissionSubmission.correct.is_(True)).first() is not None
    attempts = db.query(MissionSubmission).filter(MissionSubmission.mission_id == mission.id, MissionSubmission.user_id == user.id, MissionSubmission.correct.is_(False)).count()
    return {
        "slug": mission.slug, "title": mission.title, "author_name": mission.author_name,
        "categories": categories if isinstance(categories, list) else [], "description": mission.description,
        "challenges": challenges,
        "flag": None if not policy else {"format": policy.flag_format, "points": policy.points, "target_type": policy.target_type, "target_url": policy.target_url, "solved": solved_mission, "attempts_used": attempts, "max_attempts": policy.max_attempts},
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


@router.post("/{slug}/submit")
def submit_mission_flag(slug: str, payload: MissionSubmitIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    mission = db.query(Mission).filter(Mission.slug == slug, Mission.status == MISSION_PUBLISHED).first()
    if not mission:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    policy = db.get(MissionFlagPolicy, mission.id)
    if not policy:
        raise HTTPException(status_code=400, detail="Cette mission ne possède pas de validation de flag.")
    already = db.query(MissionSubmission.id).filter(MissionSubmission.mission_id == mission.id, MissionSubmission.user_id == user.id, MissionSubmission.correct.is_(True)).first()
    if already:
        return {"correct": False, "already_solved": True, "message": "Mission déjà validée.", "points_awarded": 0}
    failed = db.query(MissionSubmission).filter(MissionSubmission.mission_id == mission.id, MissionSubmission.user_id == user.id, MissionSubmission.correct.is_(False)).count()
    if failed >= policy.max_attempts:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Nombre maximal de tentatives atteint.")
    correct = matches(policy, mission, user, payload.flag)
    db.add(MissionSubmission(mission_id=mission.id, user_id=user.id, submitted_flag=payload.flag.strip(), correct=correct))
    if correct:
        user.points += policy.points
        db.add(user)
    db.commit()
    return {"correct": correct, "already_solved": False, "message": "Mission validée." if correct else "Flag incorrect.", "points_awarded": policy.points if correct else 0}
