"""Recréation des comptes administrateurs de la plateforme.

À lancer UNE SEULE FOIS après le reset de la base :

    docker compose exec backend python -m seed.admin_accounts

Le script est idempotent : un compte déjà présent n'est pas dupliqué, et son
mot de passe est réaligné sur la valeur de ACCOUNTS.
"""
from __future__ import annotations

import datetime as dt

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import ROLE_ADMIN, STATUS_ACTIVE, User
from app.security import hash_password

# (username, email, mot de passe)
ACCOUNTS = [
    ("Le_Geek", "legeek@pighack.local", "S4HmEb69!"),
    ("aurel", "aurel@pighack.local", "Aurel@123"),
    ("dlnhack", "dlnhack@pighack.local", "dlnhack26"),
    ("k1lls3vr4q", "k1lls3vr4q@pighack.local", "Daziano"),
]


def main() -> None:
    db: Session = SessionLocal()
    created, updated = 0, 0

    for username, email, password in ACCOUNTS:
        user = db.query(User).filter(User.username == username).first()

        if user is None:
            # Collision d'e-mail avec un autre compte : on libère l'adresse.
            clash = db.query(User).filter(User.email == email).first()
            if clash:
                clash.email = f"{clash.username}.ancien@pighack.local"
                db.add(clash)

            db.add(
                User(
                    username=username,
                    email=email,
                    password_hash=hash_password(password),
                    role=ROLE_ADMIN,
                    status=STATUS_ACTIVE,
                    points=0,
                )
            )
            created += 1
            print(f"  + {username:12} cree")
        else:
            # Le role et le mot de passe sont reappliques : le compte reste
            # utilisable meme s'il a ete banni ou degrade entre-temps.
            user.role = ROLE_ADMIN
            user.status = STATUS_ACTIVE
            user.password_hash = hash_password(password)
            user.email = email
            db.add(user)
            updated += 1
            print(f"  = {username:12} reinitialise")

    db.commit()
    total = db.query(User).count()
    db.close()

    print(f"\nComptes administrateurs : {created} crees, {updated} reinitialises, "
          f"{total} compte(s) au total.")


if __name__ == "__main__":
    main()