"""Routeur soumissions — historique personnel des flags tentés.

Route : GET /api/submissions/me → toutes les tentatives du joueur connecté.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Challenge, Submission, User
from app.schemas import SubmissionOut

router = APIRouter(prefix="/submissions", tags=["submissions"])


@router.get("/me", response_model=list[SubmissionOut])
def my_submissions(
    limit: int = 200,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = (
        db.query(Submission, Challenge.title, Challenge.slug)
        .join(Challenge, Challenge.id == Submission.challenge_id)
        .filter(Submission.user_id == user.id)
        .order_by(Submission.submitted_at.desc())
        .limit(min(limit, 1000))
        .all()
    )
    return [
        SubmissionOut(
            id=s.id,
            challenge_id=s.challenge_id,
            challenge_title=ctitle,
            challenge_slug=cslug,
            user_id=s.user_id,
            username=user.username,
            submitted_flag=s.submitted_flag,
            correct=s.correct,
            submitted_at=s.submitted_at,
        )
        for s, ctitle, cslug in rows
    ]