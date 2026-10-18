"""Routeur défis — cœur du format Jeopardy.

Endpoints :
* GET  /api/challenges                  → grille publique (catégorie, points, résolu ?)
* GET  /api/challenges/{slug}           → détail d'un défi
* POST /api/challenges/{slug}/submit    → soumission d'un flag
* POST /api/challenges/{slug}/hints/{id}/reveal → achat d'un indice (déduit des points)

Le flag n'est jamais renvoyé par l'API : il ne sert qu'à la comparaison
serveur-side dans `submit_flag`.
"""
from __future__ import annotations

from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db
from app.deps import get_current_user
from app.models import (
    CHALLENGE_ACTIVE,
    Category,
    Challenge,
    ChallengeFile,
    Hint,
    Submission,
    User,
    UserHint,
)
from app.schemas import (
    ChallengeDetailOut,
    ChallengeListItem,
    FileOut,
    HintOut,
    SubmitIn,
    SubmitResult,
)

router = APIRouter(prefix="/challenges", tags=["challenges"])


def _solved_slugs(db: Session, user: User | None) -> set[str]:
    """Slugs des défis déjà résolus par ce joueur (une seule requête)."""
    if user is None:
        return set()
    rows = (
        db.query(Challenge.slug)
        .join(Submission, Submission.challenge_id == Challenge.id)
        .filter(Submission.user_id == user.id, Submission.correct.is_(True))
        .distinct()
        .all()
    )
    return {r[0] for r in rows}


def _solve_count(db: Session, challenge_id: int) -> int:
    return (
        db.query(Submission)
        .filter(
            Submission.challenge_id == challenge_id,
            Submission.correct.is_(True),
        )
        .count()
    )


def _first_blood(db: Session, challenge_id: int) -> str | None:
    """Pseudo du premier joueur à avoir résolu ce défi."""
    row = (
        db.query(User.username)
        .join(Submission, Submission.user_id == User.id)
        .filter(
            Submission.challenge_id == challenge_id,
            Submission.correct.is_(True),
        )
        .order_by(Submission.submitted_at.asc())
        .first()
    )
    return row[0] if row else None


# ─────────────────────────────────────────────────────────────────────────
# Grille publique
# ─────────────────────────────────────────────────────────────────────────
@router.get("", response_model=list[ChallengeListItem])
def list_challenges(
    db: Session = Depends(get_db),
    # Connexion obligatoire : sans compte, on ne voit ni la grille ni les
    # énoncés (le front redirige, mais c'est ici que la règle est appliquée).
    user: User = Depends(get_current_user),
):
    challenges = (
        db.query(Challenge)
        .options(joinedload(Challenge.category), joinedload(Challenge.hints))
        .filter(Challenge.status == CHALLENGE_ACTIVE, Challenge.deleted_at.is_(None))
        .order_by(Challenge.points.asc(), Challenge.title.asc())
        .all()
    )
    solved = _solved_slugs(db, user)

    return [
        ChallengeListItem(
            id=c.id,
            slug=c.slug,
            title=c.title,
            category_id=c.category_id,
            category_slug=c.category.slug if c.category else "",
            category_name=c.category.name if c.category else "",
            category_accent=c.category.accent if c.category else "#22d3ee",
            difficulty=c.difficulty,
            points=c.points,
            author_name=c.author_name or "",
            solved=c.slug in solved,
            solve_count=_solve_count(db, c.id),
            hint_count=len(c.hints),
            file_count=len(c.files),
            first_blood=_first_blood(db, c.id),
        )
        for c in challenges
    ]


# ─────────────────────────────────────────────────────────────────────────
# Catégories (pour construire la grille côté client)
# ─────────────────────────────────────────────────────────────────────────
@router.get("/categories", response_model=list[dict])
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(Category).order_by(Category.order_index.asc()).all()
    return [
        {
            "id": c.id,
            "slug": c.slug,
            "name": c.name,
            "description": c.description,
            "accent": c.accent,
            "order_index": c.order_index,
        }
        for c in cats
    ]


# ─────────────────────────────────────────────────────────────────────────
# Détail d'un défi
# ─────────────────────────────────────────────────────────────────────────
@router.get("/{slug}", response_model=ChallengeDetailOut)
def detail_challenge(
    slug: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    c = (
        db.query(Challenge)
        .options(joinedload(Challenge.hints), joinedload(Challenge.files))
        .filter(
            Challenge.slug == slug,
            Challenge.status == CHALLENGE_ACTIVE,
            Challenge.deleted_at.is_(None),
        )
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    # Indices déjà révélés par ce joueur
    revealed_ids: set[int] = set()
    if user is not None:
        revealed_ids = {
            uid
            for (uid,) in db.query(UserHint.hint_id)
            .filter(UserHint.user_id == user.id)
            .all()
        }

    already_solved = c.slug in _solved_slugs(db, user)
    attempts_used = 0
    if user is not None:
        attempts_used = (
            db.query(Submission)
            .filter(
                Submission.user_id == user.id,
                Submission.challenge_id == c.id,
                Submission.correct.is_(False),
            )
            .count()
        )

    return ChallengeDetailOut(
        id=c.id,
        slug=c.slug,
        title=c.title,
        category_id=c.category_id,
        category_slug=c.category.slug if c.category else "",
        category_name=c.category.name if c.category else "",
        difficulty=c.difficulty,
        points=c.points,
        author_name=c.author_name or "",
        description=c.description,
        flag_format=c.flag_format,
        target_type=c.target_type,
        target_url=c.target_url,
        solved=already_solved,
        solve_count=_solve_count(db, c.id),
        hint_count=len(c.hints),
        file_count=len(c.files),
        first_blood=_first_blood(db, c.id),
        hints=[
            HintOut(
                id=h.id,
                cost=h.cost,
                order_index=h.order_index,
                revealed=h.id in revealed_ids,
                content=h.content if h.id in revealed_ids else None,
            )
            for h in c.hints
        ],
        files=[FileOut(id=f.id, original_name=f.original_name, size=f.size) for f in c.files],
        attempts_used=attempts_used,
        max_attempts=c.max_attempts,
    )


# ─────────────────────────────────────────────────────────────────────────
# Soumission d'un flag
# ─────────────────────────────────────────────────────────────────────────
@router.post("/{slug}/submit", response_model=SubmitResult)
def submit_flag(
    slug: str,
    form: SubmitIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Un défi n'est jouable que s'il est PUBLIÉ : ni masqué, ni supprimé.
    # Sans ce filtre, connaître le slug suffisait à valider le flag d'un défi
    # retiré de la grille — et à encaisser les points.
    c = (
        db.query(Challenge)
        .filter(
            Challenge.slug == slug,
            Challenge.status == CHALLENGE_ACTIVE,
            Challenge.deleted_at.is_(None),
        )
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    # Déjà résolu ? On n'accorde jamais les points deux fois.
    already = (
        db.query(Submission)
        .filter(
            Submission.user_id == user.id,
            Submission.challenge_id == c.id,
            Submission.correct.is_(True),
        )
        .count()
    )
    if already:
        return SubmitResult(
            correct=False,
            message="Défi déjà résolu.",
            already_solved=True,
            attempts_used=0,
            max_attempts=c.max_attempts,
        )

    # Plafond de tentatives/global
    if c.max_attempts is not None:
        total_failed = (
            db.query(Submission)
            .filter(
                Submission.user_id == user.id,
                Submission.challenge_id == c.id,
                Submission.correct.is_(False),
            )
            .count()
        )
        if total_failed >= c.max_attempts:
            raise HTTPException(
                status_code=429,
                detail=f"Nombre maximal de tentatives atteint ({c.max_attempts}).",
            )

    # Comparaison insensible à la casse et aux espaces (le flag reste secret).
    correct = form.flag.strip() == c.flag.strip()

    sub = Submission(
        user_id=user.id,
        challenge_id=c.id,
        submitted_flag=form.flag.strip(),
        correct=correct,
    )
    db.add(sub)

    if correct:
        # Premier sang = aucun joueur n'avait encore résolu ce défi.
        first = _solve_count(db, c.id) == 0
        user.points += c.points
        db.add(user)
        db.commit()
        return SubmitResult(
            correct=True,
            message=f"Flag correct. +{c.points} points.",
            points_awarded=c.points,
            first_blood=first,
            attempts_used=0,
            max_attempts=c.max_attempts,
        )

    db.commit()
    attempts_used = (
        db.query(Submission)
        .filter(
            Submission.user_id == user.id,
            Submission.challenge_id == c.id,
            Submission.correct.is_(False),
        )
        .count()
    )
    return SubmitResult(
        correct=False,
        message="Flag incorrect.",
        attempts_used=attempts_used,
        max_attempts=c.max_attempts,
    )


# ─────────────────────────────────────────────────────────────────────────
# Achat d'un indice (coût déduit une seule fois)
# ─────────────────────────────────────────────────────────────────────────
@router.post("/{slug}/hints/{hint_id}/reveal", response_model=HintOut)
def reveal_hint(
    slug: str,
    hint_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Un défi n'est jouable que s'il est PUBLIÉ : ni masqué, ni supprimé.
    # Sans ce filtre, connaître le slug suffisait à valider le flag d'un défi
    # retiré de la grille — et à encaisser les points.
    c = (
        db.query(Challenge)
        .filter(
            Challenge.slug == slug,
            Challenge.status == CHALLENGE_ACTIVE,
            Challenge.deleted_at.is_(None),
        )
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    hint = db.query(Hint).filter(Hint.id == hint_id, Hint.challenge_id == c.id).first()
    if not hint:
        raise HTTPException(status_code=404, detail="Indice introuvable.")

    already = (
        db.query(UserHint)
        .filter(UserHint.user_id == user.id, UserHint.hint_id == hint.id)
        .first()
    )
    if already:
        return HintOut(
            id=hint.id,
            cost=hint.cost,
            order_index=hint.order_index,
            revealed=True,
            content=hint.content,
        )

    # On ne vend pas d'indice à quelqu'un qui a déjà le point.
    solved = (
        db.query(Submission)
        .filter(
            Submission.user_id == user.id,
            Submission.challenge_id == c.id,
            Submission.correct.is_(True),
        )
        .count()
    )
    if solved:
        raise HTTPException(status_code=400, detail="Défi déjà résolu.")

    # Le score ne descend pas sous zéro : un indice gratuit de qualité reste gratuit.
    user.points = max(0, user.points - hint.cost)
    db.add(user)
    db.add(UserHint(user_id=user.id, hint_id=hint.id))
    db.commit()

    return HintOut(
        id=hint.id,
        cost=hint.cost,
        order_index=hint.order_index,
        revealed=True,
        content=hint.content,
    )

# ─────────────────────────────────────────────────────────────────────────
# Téléchargement d'un fichier attaché
# ─────────────────────────────────────────────────────────────────────────
@router.get("/{slug}/files/{file_id}")
def download_file(
    slug: str,
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Télécharge un artefact attaché au défi.

    Le chemin servi est reconstruit depuis le `stored_name` (un UUID), jamais
    depuis le nom d'origine : impossible de sortir du répertoire de stockage.
    """
    # Un défi n'est jouable que s'il est PUBLIÉ : ni masqué, ni supprimé.
    # Sans ce filtre, connaître le slug suffisait à valider le flag d'un défi
    # retiré de la grille — et à encaisser les points.
    c = (
        db.query(Challenge)
        .filter(
            Challenge.slug == slug,
            Challenge.status == CHALLENGE_ACTIVE,
            Challenge.deleted_at.is_(None),
        )
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    entree = db.get(ChallengeFile, file_id)
    if not entree or entree.challenge_id != c.id:
        raise HTTPException(status_code=404, detail="Fichier introuvable.")

    chemin = Path(settings.files_dir) / f"challenge-{c.id}" / entree.stored_name
    if not chemin.is_file():
        raise HTTPException(status_code=404, detail="Fichier absent du stockage.")

    # Le nom d'origine est proposé au téléchargement (Content-Disposition) ;
    # il est encodé pour être sûr avec les caractères non-ASCII.
    nom_encode = quote(entree.original_name)
    return FileResponse(
        chemin,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{nom_encode}"},
    )
