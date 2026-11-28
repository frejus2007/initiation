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

import datetime as dt
import os

from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db
from app.organizer import resolve_organizer
from app.deps import get_current_user
from app.antibot import automation_reason
from app.pow import make_challenge, verify as verify_pow
from app.rate_limit import submit_user_limiter, reveal_user_limiter
from app.autoban import maybe_autoban
from app.notify import broadcast
from app.mission_service import challenge_is_unlocked
from app.models import (
    Notification,
    LogEntry,
    CHALLENGE_ACTIVE,
    ROLE_ADMIN,
    Category,
    Challenge,
    ChallengeFile,
    Hint,
    Setting,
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

# Anti-dump : nombre maximal de défis résolus dans une courte fenêtre. Un humain
# ne résout pas 6 défis en une minute ; un agent qui « soumet tous les flags
# accumulés » le fait. Purement temporel (côté serveur), donc non contournable
# en lisant le code : l'agent ne peut l'éviter qu'en ralentissant fortement.
SOLVE_VELOCITY_WINDOW = int(os.environ.get("SOLVE_VELOCITY_WINDOW", "60"))
SOLVE_VELOCITY_MAX = int(os.environ.get("SOLVE_VELOCITY_MAX", "5"))

router = APIRouter(prefix="/challenges", tags=["challenges"])


def _require_challenges_open(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    """Bloque l'accès aux challenges quand la compétition est fermée (sauf admins)."""
    if user.role == ROLE_ADMIN:
        return
    row = db.query(Setting).filter(Setting.key == "challenges_open").first()
    value = row.value if row else "true"
    if value.strip().lower() not in ("1", "true", "yes", "on"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"message": "Les challenges ne sont pas encore accessibles.", "code": "challenges_locked"},
        )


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
    _guard: None = Depends(_require_challenges_open),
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
        if challenge_is_unlocked(db, user, c.id)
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
@router.get("/pow")
def pow_challenge(request: Request, user: User = Depends(get_current_user), _guard: None = Depends(_require_challenges_open)):
    """Émet un défi de preuve de travail (à résoudre avant de soumettre un flag)."""
    if automation_reason(request):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Depuis le site, dans un navigateur.")
    return make_challenge(user.id)


@router.get("/{slug}", response_model=ChallengeDetailOut)
def detail_challenge(
    slug: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _guard: None = Depends(_require_challenges_open),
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
    if not challenge_is_unlocked(db, user, c.id):
        # 404 volontaire : un joueur ne doit ni voir le titre, ni déduire
        # l'existence d'un défi narratif non encore déverrouillé.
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
        course=c.course,
        flag_format=c.flag_format,
        target_type=c.target_type,
        target_url=c.target_url,
        solved=already_solved,
        solve_count=_solve_count(db, c.id),
        hint_count=len(c.hints),
        file_count=len(c.files),
        first_blood=_first_blood(db, c.id),
        organizer_id=(_org.id if (_org := resolve_organizer(db, c)) else None),
        organizer_username=(_org.username if _org else None),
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
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _guard: None = Depends(_require_challenges_open),
):
    # Anti-automatisation : la soumission doit venir d'un navigateur humain sur
    # le site. Un agent (script OU navigateur piloté) est bloqué et journalisé.
    reason = automation_reason(request)
    if reason:
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Soumission bloquée — {reason} — sur « {slug} »",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Les soumissions doivent se faire depuis le site, dans un navigateur.",
        )
    # Cadence anormale (par joueur) = comportement de bot.
    if not submit_user_limiter.hit(f"u{user.id}"):
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Cadence de soumission anormale sur « {slug} » (possible script)",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop de soumissions en peu de temps. Patientez quelques instants.",
            headers={"Retry-After": "30"},
        )

    # Preuve de travail : la soumission doit porter la solution d'un défi émis
    # par le serveur (à usage unique). Un script qui rejoue une requête échoue.
    if not verify_pow(request.headers.get("x-pow", ""), request.headers.get("x-pow-nonce", ""), user.id):
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Soumission bloquée — preuve de travail invalide — sur « {slug} »",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vérification anti-automatisation échouée. Rechargez la page et réessayez.",
        )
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
    if not challenge_is_unlocked(db, user, c.id):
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

    if correct:
        # Garde anti-automatisation : trop de résolutions correctes en peu de
        # temps = dump de flags par un agent. On refuse AVANT d'enregistrer
        # (sinon le défi compterait comme résolu) et on signale.
        window_start = dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=SOLVE_VELOCITY_WINDOW)
        recent_solves = (
            db.query(Submission)
            .filter(
                Submission.user_id == user.id,
                Submission.correct.is_(True),
                Submission.submitted_at >= window_start,
            )
            .count()
        )
        if recent_solves >= SOLVE_VELOCITY_MAX:
            db.add(LogEntry(
                level="warning", source="antibot",
                message=f"Cadence de résolution anormale ({recent_solves + 1} défis en {SOLVE_VELOCITY_WINDOW}s) — automatisation probable",
                actor=user.username,
            ))
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Cadence de résolution anormale détectée. Patientez un moment avant de valider un nouveau défi.",
                headers={"Retry-After": str(SOLVE_VELOCITY_WINDOW)},
            )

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
        if first:
            # Le résolveur est félicité ; tous les autres joueurs sont prévenus.
            lien = f"/defi/?slug={c.slug}"
            db.add(Notification(
                user_id=user.id, kind="firstblood",
                title=f"Premier sang sur « {c.title} » !",
                message=f"Tu es le premier à résoudre ce défi. +{c.points} points.",
                link=lien,
            ))
            broadcast(
                db, kind="firstblood_watch",
                title=f"Premier sang — {c.title}",
                message=f"{user.username} a décroché le premier sang sur « {c.title} ».",
                link=lien, exclude_user_id=user.id,
            )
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
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _guard: None = Depends(_require_challenges_open),
):
    # Mêmes gardes que la soumission de flag : navigateur humain, cadence par
    # joueur plafonnée, et preuve de travail à usage unique. Un en-tête forgé
    # (curl, script) ne suffit plus — il faut aussi résoudre un défi PoW frais.
    reason = automation_reason(request)
    if reason:
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Achat d'indice bloqué — {reason} — sur « {slug} »",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Action possible uniquement depuis le site, dans un navigateur.",
        )
    if not reveal_user_limiter.hit(f"u{user.id}"):
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Cadence d'achat d'indice anormale sur « {slug} » (possible script)",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop d'achats d'indices en peu de temps. Patientez quelques instants.",
            headers={"Retry-After": "30"},
        )
    if not verify_pow(request.headers.get("x-pow", ""), request.headers.get("x-pow-nonce", ""), user.id):
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Achat d'indice bloqué — preuve de travail invalide — sur « {slug} »",
            actor=user.username,
        ))
        maybe_autoban(db, user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vérification anti-automatisation échouée. Rechargez la page et réessayez.",
        )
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
    if not challenge_is_unlocked(db, user, c.id):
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
    _guard: None = Depends(_require_challenges_open),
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
    if not challenge_is_unlocked(db, user, c.id):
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
