"""Règles serveur de visibilité des challenges dépendants d'une mission."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import MISSION_PUBLISHED, Mission, MissionChallenge, Submission, User


def challenge_is_unlocked(db: Session, user: User, challenge_id: int) -> bool:
    """Un défi mission n'est visible que si une de ses chaînes est satisfaite.

    La règle est appliquée aux endpoints liste, détail, fichiers et soumission,
    jamais uniquement au frontend. Les admins conservent une vue complète pour
    pouvoir préparer et diagnostiquer les missions.
    """
    if user.role == "admin":
        return True
    memberships = (
        db.query(MissionChallenge)
        .join(Mission, Mission.id == MissionChallenge.mission_id)
        .filter(MissionChallenge.challenge_id == challenge_id, Mission.status == MISSION_PUBLISHED)
        .all()
    )
    if not memberships:
        return True
    solved_ids = {
        challenge_id for (challenge_id,) in db.query(Submission.challenge_id)
        .filter(Submission.user_id == user.id, Submission.correct.is_(True)).distinct().all()
    }
    for membership in memberships:
        blockers = (
            db.query(MissionChallenge.challenge_id)
            .filter(
                MissionChallenge.mission_id == membership.mission_id,
                MissionChallenge.required.is_(True),
                MissionChallenge.order_index < membership.order_index,
            ).all()
        )
        if all(previous_id in solved_ids for (previous_id,) in blockers):
            return True
    return False
