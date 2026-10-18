"""Seed PIGHACK — 7 catégories × 5 défis, indices et explications.

Idempotent : relancer le seed ne duplique rien (il teste l'existence avant
d'écrire). Les flags respectent tous le format `PGH{...}`.

Usage (dans le conteneur backend) :
    python -m seed.challenges_seed
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import Category, Challenge, Hint, ROLE_ADMIN, User

# --------------------------------------------------------------------------
# Catégories : (slug, nom, description, accent)
# --------------------------------------------------------------------------
CATEGORIES = []  # vide : les categories sont creees via l admin

# --------------------------------------------------------------------------
# Défis : catégorie, slug, titre, points, difficulté, description,
#         flag, auteur, [indices (coût, contenu)], explication
# --------------------------------------------------------------------------
CHALLENGES = []  # vide : les defis sont geres depuis l admin


def slugify(title: str) -> str:
    import unicodedata

    norm = unicodedata.normalize("NFKD", title.lower())
    ascii_only = "".join(c for c in norm if not unicodedata.combining(c))
    out = "".join(c if c.isalnum() else "-" for c in ascii_only)
    while "--" in out:
        out = out.replace("--", "-")
    return out.strip("-")[:120]


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()

    # --- Catégories ---
    cats: dict[str, Category] = {}
    for order, (slug, name, desc, accent) in enumerate(CATEGORIES, start=1):
        cat = db.query(Category).filter(Category.slug == slug).first()
        if not cat:
            cat = Category(slug=slug, name=name, description=desc, accent=accent, order_index=order)
            db.add(cat)
            db.flush()
        cats[slug] = cat
    db.commit()

    # --- Défis ---
    created = 0
    for (
        cat_slug, slug, title, points, difficulty, description,
        flag, author, hints, solution,
    ) in CHALLENGES:
        existing = db.query(Challenge).filter(Challenge.slug == slug).first()
        if existing:
            continue
        ch = Challenge(
            slug=slug,
            title=title,
            description=description.strip() + "\n\n**Explication :** " + solution,
            category_id=cats[cat_slug].id,
            difficulty=difficulty,
            points=points,
            flag=flag,
            flag_format="PGH{...}",
            author_name=author,
            status="active",
            order_index=cats[cat_slug].order_index,
            max_attempts=None,
        )
        db.add(ch)
        db.flush()
        for idx, (cost, content) in enumerate(hints, start=1):
            db.add(Hint(challenge_id=ch.id, cost=cost, order_index=idx, content=content))
        created += 1
    db.commit()

    # --- Administrateur ---
    # Aucun compte n'est créé par défaut : le seed ne contient QUE le contenu
    # (catégories + défis). Les comptes se font par auto-inscription depuis
    # /connexion, puis un administrateur elevate le premier d'entre eux via
    # l'API admin (PUT /api/admin/users/{id}/role) ou directement en SQL :
    #
    #   UPDATE users SET role = 'admin' WHERE username = 'mon_pseudo';
    #
    # Créer un admin ici avec un mot de passe connu serait une faille : ce
    # fichier part en production et tout le monde connaîtrait le couple.
    admin_count = db.query(User).filter(User.role == ROLE_ADMIN).count()
    if admin_count == 0:
        print("Aucun administrateur — créez un compte puis : "
              "UPDATE users SET role = 'admin' WHERE username = '...';")

    print(f"Seed terminé — {len(CATEGORIES)} catégories, {created} défis créés, "
          f"{db.query(Challenge).count()} défis au total.")
    db.close()


if __name__ == "__main__":
    init_db()