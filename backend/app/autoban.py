"""Ban automatique d'un compte au-delà d'un seuil de tentatives bloquées.

Chaque rejet anti-automatisation est journalisé (`source="antibot"`, `actor` =
pseudo du joueur). Un joueur honnête n'en déclenche pas vingt ; un script en
rafale, si. Dès qu'un même compte dépasse le seuil, on le bannit : les appels
suivants sont alors refusés par `get_current_user` (statut « banni » → 403).

Le seuil et le comptage sont les mêmes en direct (après chaque blocage) et en
rétroactif (backfill sur les logs déjà présents), pour un comportement cohérent.
"""
from __future__ import annotations

import os

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import LogEntry, User, ROLE_ADMIN, STATUS_BANNED

# « dépasse 20 » : on bannit à partir de la 21ᵉ tentative bloquée.
AUTOBAN_THRESHOLD = int(os.environ.get("ANTIBOT_AUTOBAN_THRESHOLD", "20"))


def count_blocks(db: Session, username: str) -> int:
    """Nombre de tentatives bloquées (antibot) déjà au nom de ce compte."""
    return (
        db.query(func.count(LogEntry.id))
        .filter(LogEntry.source == "antibot", LogEntry.actor == username)
        .scalar()
        or 0
    )


def maybe_autoban(db: Session, user: User | None) -> bool:
    """Bannit `user` s'il dépasse le seuil de tentatives bloquées.

    À appeler APRÈS avoir ajouté au `db` le `LogEntry` du blocage courant (il est
    compté grâce à l'autoflush de SQLAlchemy) et AVANT le `commit`, qui persistera
    d'un coup le blocage, le changement de statut et la ligne de journal du ban.
    Renvoie True si un ban vient d'être posé. N'affecte jamais un administrateur
    ni un compte déjà banni.
    """
    if user is None or user.role == ROLE_ADMIN or user.status == STATUS_BANNED:
        return False
    # La session est en autoflush=False : on pousse explicitement le LogEntry du
    # blocage courant (ajouté juste avant l'appel) pour qu'il entre dans le compte.
    db.flush()
    blocked = count_blocks(db, user.username)
    if blocked > AUTOBAN_THRESHOLD:
        user.status = STATUS_BANNED
        db.add(LogEntry(
            level="warning", source="antibot",
            message=(
                f"Compte banni automatiquement — {blocked} tentatives bloquées "
                f"(seuil {AUTOBAN_THRESHOLD})"
            ),
            actor=user.username,
        ))
        return True
    return False
