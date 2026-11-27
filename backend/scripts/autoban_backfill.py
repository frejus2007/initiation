"""Applique la règle de ban automatique aux tentatives bloquées DÉJÀ présentes.

Compte, pour chaque `actor`, les lignes de journal `source="antibot"` et bannit
tout compte joueur (non-admin, pas déjà banni) qui dépasse le seuil. Même seuil
et même comptage qu'en direct (`app.autoban`). Idempotent : relançable sans
effet de bord (les comptes déjà bannis sont ignorés).

Usage (depuis le dossier backend, ou dans le conteneur) :
    python -m scripts.autoban_backfill            # applique
    python -m scripts.autoban_backfill --dry-run  # montre sans bannir
"""
from __future__ import annotations

import sys

from sqlalchemy import func

from app.database import SessionLocal
from app.models import LogEntry, User, ROLE_ADMIN, STATUS_BANNED
from app.autoban import AUTOBAN_THRESHOLD


def main(dry_run: bool = False) -> int:
    db = SessionLocal()
    try:
        rows = (
            db.query(LogEntry.actor, func.count(LogEntry.id))
            .filter(LogEntry.source == "antibot", LogEntry.actor.isnot(None))
            .group_by(LogEntry.actor)
            .having(func.count(LogEntry.id) > AUTOBAN_THRESHOLD)
            .all()
        )
        banned = []
        skipped = []
        for actor, count in rows:
            user = db.query(User).filter(User.username == actor).first()
            if user is None:
                skipped.append((actor, count, "aucun compte à ce pseudo"))
                continue
            if user.role == ROLE_ADMIN:
                skipped.append((actor, count, "administrateur — jamais banni"))
                continue
            if user.status == STATUS_BANNED:
                skipped.append((actor, count, "déjà banni"))
                continue
            banned.append((actor, count))
            if not dry_run:
                user.status = STATUS_BANNED
                db.add(LogEntry(
                    level="warning", source="antibot",
                    message=(
                        f"Compte banni automatiquement (rétroactif) — {count} "
                        f"tentatives bloquées (seuil {AUTOBAN_THRESHOLD})"
                    ),
                    actor=user.username,
                ))
        if not dry_run:
            db.commit()

        tag = "[dry-run] " if dry_run else ""
        print(f"{tag}Seuil : > {AUTOBAN_THRESHOLD} tentatives bloquées.")
        print(f"{tag}Comptes bannis : {len(banned)}")
        for actor, count in banned:
            print(f"  - {actor} ({count} blocages)")
        if skipped:
            print(f"{tag}Dépassent le seuil mais ignorés : {len(skipped)}")
            for actor, count, why in skipped:
                print(f"  - {actor} ({count}) : {why}")
        return len(banned)
    finally:
        db.close()


if __name__ == "__main__":
    main(dry_run="--dry-run" in sys.argv)
