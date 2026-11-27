"""Diffusion de notifications aux joueurs.

Une notification = une ligne par destinataire (modèle Notification). Diffuser
revient donc à insérer une ligne pour chaque joueur actif. Les administrateurs
en sont exclus : ils organisent, ils ne jouent pas.
"""
from __future__ import annotations

import datetime as dt

from sqlalchemy.orm import Session

from app.models import Notification, ROLE_USER, STATUS_ACTIVE, User


def broadcast(
    db: Session,
    *,
    kind: str,
    title: str,
    message: str = "",
    link: str = "",
    exclude_user_id: int | None = None,
) -> tuple[int, dt.datetime]:
    """Crée une notification identique pour chaque joueur actif.

    Toutes les lignes d'une même diffusion partagent le même `created_at`, ce
    qui permet de les regrouper ensuite (historique côté admin). Ne commit pas :
    l'appelant reste maître de la transaction.
    """
    now = dt.datetime.now(dt.timezone.utc)
    ids = [
        uid
        for (uid,) in db.query(User.id)
        .filter(User.role == ROLE_USER, User.status == STATUS_ACTIVE)
        .all()
        if uid != exclude_user_id
    ]
    for uid in ids:
        db.add(Notification(
            user_id=uid, kind=kind, title=title,
            message=message, link=link, created_at=now,
        ))
    return len(ids), now
