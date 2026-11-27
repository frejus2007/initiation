"""Résolution de l'organisateur d'un défi.

L'organisateur = le compte administrateur qui a enregistré le défi
(`created_by`), prioritaire. À défaut (anciens défis sans `created_by`), on
retombe sur un admin actif dont le nom d'utilisateur correspond au texte libre
`author_name`. Renvoie None si rien de fiable : le joueur choisit alors lui-même.
"""
from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ROLE_ADMIN, STATUS_ACTIVE, Challenge, User


def resolve_organizer(db: Session, challenge: Challenge) -> User | None:
    if challenge.created_by:
        u = db.get(User, challenge.created_by)
        if u and u.role == ROLE_ADMIN and u.status == STATUS_ACTIVE:
            return u
    name = (challenge.author_name or "").strip()
    if name:
        u = (
            db.query(User)
            .filter(
                User.role == ROLE_ADMIN,
                User.status == STATUS_ACTIVE,
                func.lower(User.username) == name.lower(),
            )
            .first()
        )
        if u:
            return u
    return None
