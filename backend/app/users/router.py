"""Routeur utilisateurs — profil, statistiques personnelles, classement.

Routes :
* GET /api/users/me             → profil complet du joueur connecté
* PUT /api/users/me             → modifier son e-mail / pseudo
* GET /api/users/me/stats       → statistiques détaillées (résolutions, indices, rang)
* GET /api/users/scoreboard     → classement général (réservé ou public selon réglage)
* GET /api/users/{user_id}      → profil public d'un joueur
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_optional_user
from app.models import (
    CHALLENGE_ACTIVE,
    Challenge,
    Hint,
    ROLE_USER,
    STATUS_ACTIVE,
    Submission,
    Mission,
    MissionSubmission,
    MISSION_PUBLISHED,
    User,
    UserHint,
)
from app.schemas import (
    PlayerStats,
    ScoreboardEntry,
    ScoreboardOut,
    ScoreEvolutionSeries,
    SolveOut,
    UserOut,
    UserPublicOut,
    UserUpdate,
)
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


# ─────────────────────────────────────────────────────────────────────────
# Profil du joueur connecté
# ─────────────────────────────────────────────────────────────────────────
@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.put("/me", response_model=UserOut)
def update_me(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.email is not None:
        clash = (
            db.query(User)
            .filter(User.email == payload.email, User.id != user.id)
            .first()
        )
        if clash:
            raise HTTPException(status_code=400, detail="E-mail déjà utilisé.")
        user.email = payload.email

    if payload.username is not None:
        clash = (
            db.query(User)
            .filter(User.username == payload.username, User.id != user.id)
            .first()
        )
        if clash:
            raise HTTPException(status_code=400, detail="Pseudo déjà utilisé.")
        user.username = payload.username

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


# ─────────────────────────────────────────────────────────────────────────
# Statistiques personnelles
# ─────────────────────────────────────────────────────────────────────────
@router.get("/me/stats", response_model=PlayerStats)
def my_stats(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Résolutions du joueur, avec la date de sa première soumission correcte.
    solved_rows = (
        db.query(Challenge, func.min(Submission.submitted_at))
        .join(Submission, Submission.challenge_id == Challenge.id)
        .filter(Submission.user_id == user.id, Submission.correct.is_(True))
        .group_by(Challenge.id)
        .order_by(func.min(Submission.submitted_at).asc())
        .all()
    )

    total_challenges = (
        db.query(Challenge).filter(Challenge.deleted_at.is_(None)).count()
    )

    # Rang du joueur : nombre de joueurs ayant strictement plus de points.
    rank = (
        db.query(User).filter(User.points > user.points).count() + 1
    )

    hints_unlocked = db.query(UserHint).filter(UserHint.user_id == user.id).count()
    hints_cost = (
        db.query(func.coalesce(func.sum(Hint.cost), 0))
        .join(UserHint, UserHint.hint_id == Hint.id)
        .filter(UserHint.user_id == user.id)
        .scalar()
    )

    submissions_total = (
        db.query(Submission).filter(Submission.user_id == user.id).count()
    )
    submissions_correct = len(solved_rows)

    # Premier sang : un défi dont ce joueur est le tout premier résolveur.
    first_blood_slugs: set[str] = set()
    for challenge, solved_at in solved_rows:
        earlier = (
            db.query(Submission)
            .filter(
                Submission.challenge_id == challenge.id,
                Submission.correct.is_(True),
                Submission.submitted_at < solved_at,
            )
            .count()
        )
        if earlier == 0:
            first_blood_slugs.add(challenge.slug)

    return PlayerStats(
        points=user.points,
        rank=rank,
        solved_count=submissions_correct,
        total_challenges=total_challenges,
        hints_unlocked=hints_unlocked,
        hints_cost=hints_cost,
        submissions_total=submissions_total,
        submissions_correct=submissions_correct,
        solves=[
            SolveOut(
                challenge_id=c.id,
                slug=c.slug,
                title=c.title,
                category=c.category.name if c.category else "",
                points=c.points,
                solved_at=solved_at,
                first_blood=c.slug in first_blood_slugs,
            )
            for c, solved_at in solved_rows
        ],
    )


# ─────────────────────────────────────────────────────────────────────────
# Classement
# ─────────────────────────────────────────────────────────────────────────
@router.get("/scoreboard/evolution", response_model=list[ScoreEvolutionSeries])
def scoreboard_evolution(limit: int = 10, db: Session = Depends(get_db)):
    """Courbe de progression des meilleurs joueurs.

    Chaque série part de 0 à l'inscription, puis suit les événements réels qui
    font bouger le score : +points à chaque flag correct, −coût à chaque
    indice payant débloqué (le score ne descend jamais sous 0, comme en jeu).
    """
    limit = max(1, min(limit, 20))
    top = (
        db.query(User)
        .filter(User.role == ROLE_USER, User.status == STATUS_ACTIVE, User.points > 0)
        .order_by(User.points.desc(), User.username.asc())
        .limit(limit)
        .all()
    )
    series: list[ScoreEvolutionSeries] = []
    for u in top:
        events: list[tuple] = [
            (at, pts)
            for at, pts in db.query(Submission.submitted_at, Challenge.points)
            .join(Challenge, Challenge.id == Submission.challenge_id)
            .filter(Submission.user_id == u.id, Submission.correct.is_(True))
            .all()
        ]
        events += [
            (at, -cost)
            for at, cost in db.query(UserHint.revealed_at, Hint.cost)
            .join(Hint, Hint.id == UserHint.hint_id)
            .filter(UserHint.user_id == u.id, Hint.cost > 0)
            .all()
        ]
        events.sort(key=lambda e: e[0])
        score = 0
        points = [{"t": u.created_at, "score": 0}]
        for at, delta in events:
            score = max(0, score + delta)
            points.append({"t": at, "score": score})
        series.append(ScoreEvolutionSeries(user_id=u.id, username=u.username, points=points))
    return series


@router.get("/scoreboard", response_model=ScoreboardOut)
def scoreboard(db: Session = Depends(get_db)):
    # Tous les comptes « joueur » apparaissent, y compris ceux qui n'ont encore
    # rien résolu : la courbe de progression doit pouvoir les montrer à 0.
    # outerjoin (et non join) : un joueur sans soumission correcte ressort
    # quand même, avec 0 résolution et aucune date.
    #
    # Les administrateurs sont EXCLUS : ils organisent la plateforme, ils ne
    # jouent pas. Le filtre est fait ici, côté serveur, et non dans le front :
    # un simple appel direct à l'API ne doit pas non plus les exposer.
    rows = (
        db.query(
            User.id,
            User.username,
            User.points,
            func.count(func.distinct(Submission.challenge_id)).label("solved"),
            func.max(Submission.submitted_at).label("last_solve"),
        )
                .outerjoin(
            Submission,
            (Submission.user_id == User.id) & (Submission.correct.is_(True)),
        )
        # Un joueur banni sort du classement, du compteur et de la courbe.
        .filter(User.role == ROLE_USER, User.status == STATUS_ACTIVE)
        .group_by(User.id)
        .order_by(
            # À points égaux, départage par ORDRE DE SOUMISSION : le joueur qui a
            # atteint ce score en premier (dernière résolution la plus ancienne)
            # passe devant. Les joueurs sans résolution (NULL) restent en bas.
            User.points.desc(),
            func.max(Submission.submitted_at).asc().nulls_last(),
            User.username.asc(),
        )
        .all()
    )

    mission_solves = {
        user_id: count
        for user_id, count in db.query(MissionSubmission.user_id, func.count(func.distinct(MissionSubmission.mission_id)))
        .join(Mission, Mission.id == MissionSubmission.mission_id)
        .filter(MissionSubmission.correct.is_(True), Mission.status == MISSION_PUBLISHED)
        .group_by(MissionSubmission.user_id).all()
    }
    entries = [
        ScoreboardEntry(
            rank=idx,
            user_id=r.id,
            username=r.username,
            points=r.points,
            solved_count=(r.solved or 0) + mission_solves.get(r.id, 0),
            last_solve_at=r.last_solve,
        )
        for idx, r in enumerate(rows, start=1)
    ]

    # Seuls les défis PUBLIÉS comptent : un défi masqué n'existe pas pour les joueurs.
    total_challenges = (
        db.query(Challenge)
        .filter(Challenge.deleted_at.is_(None), Challenge.status == CHALLENGE_ACTIVE)
        .count()
    )
    total_challenges += db.query(Mission).filter(Mission.status == MISSION_PUBLISHED).count()
    total_solves = db.query(Submission).filter(Submission.correct.is_(True)).count()

    return ScoreboardOut(
        entries=entries,
        total_players=db.query(User).filter(User.role == ROLE_USER, User.status == STATUS_ACTIVE).count(),
        total_challenges=total_challenges,
        total_solves=total_solves,
    )


# ─────────────────────────────────────────────────────────────────────────
# Profil public
# ─────────────────────────────────────────────────────────────────────────
@router.get("/{user_id}", response_model=UserPublicOut)
def public_profile(user_id: int, db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    return u
