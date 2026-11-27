"""Routeur administrateur — CRUD défis, utilisateurs, statistiques, journal.

Toutes les routes exigent le rôle `admin` (cf. `get_current_admin`).
"""
from __future__ import annotations

import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db
from app.deps import get_current_admin
from app.rate_limit import client_key
from app.notify import broadcast
from app.models import (
    Category,
    Challenge,
    ChallengeFile,
    Hint,
    LogEntry,
    Notification,
    Submission,
    User,
    UserHint,  # noqa: F401
    utcnow,
)
from app.schemas import (
    AdminStats,
    BroadcastResult,
    ChallengeAdminOut,
    ChallengeIn,
    ChallengeUpdate,
    CategoryIn,
    CategoryOut,
    HintIn,
    LogOut,
    MessageOut,
    NotificationBroadcastIn,
    SentNotificationOut,
    SubmissionOut,
    SuspectOut,
    UserOut,
    UserPointsAdjust,
    UserRoleUpdate,
    UserStatusUpdate,
    UserUsernameUpdate,
)
from app.security import hash_password

router = APIRouter(prefix="/admin", tags=["admin"])


def _slugify(text: str) -> str:
    """Slug ASCII stable : accents retirés, séparateurs en tirets.

    Le slug part dans l'URL (/defi.html?slug=…) : un espace ou un accent le
    casserait. On normalise donc TOUJOURS, même si l'admin a saisi un slug.
    """
    import unicodedata

    # Décomposition Unicode : « é » -> « e » + accent, puis on jette l'accent.
    decomposed = unicodedata.normalize("NFKD", text.lower().strip())
    ascii_only = "".join(c for c in decomposed if not unicodedata.combining(c))
    slug = "".join(c if (c.isalnum() or c in "-_") else "-" for c in ascii_only)
    # Collapse des tirets multiples et suppression des bords.
    while "--" in slug:
        slug = slug.replace("--", "-")
    return slug.strip("-")[:120] or "defi"


def _unique_slug(db: Session, wanted: str | None, fallback: str, exclude_id: int | None = None) -> str:
    # Le slug saisie est normalise comme le titre : on ne fait jamais confiance
    # a la saisie brute pour un segment d'URL.
    raw = (wanted or "").strip() or fallback
    candidate = _slugify(raw)
    base = candidate
    n = 2
    while True:
        q = db.query(Challenge).filter(Challenge.slug == candidate)
        if exclude_id is not None:
            q = q.filter(Challenge.id != exclude_id)
        if q.first() is None:
            return candidate
        candidate = f"{base}-{n}"
        n += 1


# Garde-fous d'ajustement de score (durcissement post-incident) — configurables.
ADMIN_POINTS_MAX_DELTA = int(os.environ.get("ADMIN_POINTS_MAX_DELTA", "5000"))
ADMIN_POINTS_ALERT_DELTA = int(os.environ.get("ADMIN_POINTS_ALERT_DELTA", "2000"))


def _log(db: Session, message: str, actor: str, level: str = "info",
         source: str = "admin", ip: str | None = None) -> None:
    if ip:
        message = f"{message} [IP {ip}]"
    db.add(LogEntry(level=level, source=source, message=message, actor=actor))


# ─────────────────────────────────────────────────────────────────────────
# Statistiques globales
# ─────────────────────────────────────────────────────────────────────────
@router.get("/stats", response_model=AdminStats)
def admin_stats(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    users_total = db.query(User).count()
    users_active = db.query(User).filter(User.status == "active").count()
    admins_total = db.query(User).filter(User.role == "admin").count()
    challenges_total = db.query(Challenge).filter(Challenge.deleted_at.is_(None)).count()
    challenges_active = db.query(Challenge).filter(
        Challenge.status == "active", Challenge.deleted_at.is_(None)
    ).count()
    categories_total = db.query(Category).count()
    submissions_total = db.query(Submission).count()
    submissions_correct = db.query(Submission).filter(Submission.correct.is_(True)).count()
    rate = round(100.0 * submissions_correct / submissions_total, 1) if submissions_total else 0.0

    return AdminStats(
        users_total=users_total,
        users_active=users_active,
        admins_total=admins_total,
        challenges_total=challenges_total,
        challenges_active=challenges_active,
        categories_total=categories_total,
        solves_total=submissions_correct,
        submissions_total=submissions_total,
        submissions_correct=submissions_correct,
        success_rate=rate,
    )


# ─────────────────────────────────────────────────────────────────────────
# Catégories
# ─────────────────────────────────────────────────────────────────────────
@router.get("/categories", response_model=list[CategoryOut])
def admin_categories(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    return db.query(Category).order_by(Category.order_index.asc()).all()


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(
    payload: CategoryIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if db.query(Category).filter(Category.slug == payload.slug).first():
        raise HTTPException(status_code=400, detail="Cette catégorie existe déjà.")
    cat = Category(
        slug=payload.slug,
        name=payload.name,
        description=payload.description,
        accent=payload.accent,
        order_index=payload.order_index,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


# ─────────────────────────────────────────────────────────────────────────
# Défis
# ─────────────────────────────────────────────────────────────────────────
def _admin_out(db: Session, c: Challenge) -> ChallengeAdminOut:
    """Sérialise un défi pour l'admin (indices avec leur contenu, fichiers,
    nombre de résolutions). Utilisé par la liste, la création ET la
    modification : renvoyer l'objet ORM brut faisait échouer la validation
    de la réponse (champ `revealed` absent des indices) → erreur 500.
    """
    solve_count = (
        db.query(Submission)
        .filter(Submission.challenge_id == c.id, Submission.correct.is_(True))
        .count()
    )
    return ChallengeAdminOut(
        id=c.id,
        slug=c.slug,
        title=c.title,
        description=c.description,
        course=c.course,
        category_id=c.category_id,
        category_name=c.category.name if c.category else "",
        difficulty=c.difficulty,
        points=c.points,
        flag=c.flag,
        flag_format=c.flag_format,
        target_type=c.target_type,
        target_url=c.target_url,
        author_name=c.author_name or "",
        status=c.status,
        order_index=c.order_index,
        max_attempts=c.max_attempts,
        created_at=c.created_at,
        solve_count=solve_count,
        files=[{"id": f.id, "original_name": f.original_name, "size": f.size} for f in c.files],
        hints=[
            {"id": h.id, "cost": h.cost, "order_index": h.order_index, "revealed": False, "content": h.content}
            for h in c.hints
        ],
    )


@router.get("/challenges", response_model=list[ChallengeAdminOut])
def admin_challenges(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    challenges = (
        db.query(Challenge)
        .options(
            joinedload(Challenge.files),
            joinedload(Challenge.hints),
            joinedload(Challenge.category),
        )
        .filter(Challenge.deleted_at.is_(None))
        .order_by(Challenge.points.asc(), Challenge.title.asc())
        .all()
    )
    return [_admin_out(db, c) for c in challenges]


@router.post("/challenges", response_model=ChallengeAdminOut, status_code=201)
def create_challenge(
    payload: ChallengeIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    cat = db.get(Category, payload.category_id)
    if not cat:
        raise HTTPException(status_code=400, detail="Catégorie inconnue.")

    points = payload.points if payload.points is not None else {
        "easy": 100, "medium": 200, "hard": 300, "insane": 500
    }.get(payload.difficulty, 100)

    ch = Challenge(
        slug=_unique_slug(db, payload.slug, payload.title),
        title=payload.title,
        description=payload.description,
        course=payload.course,
        category_id=payload.category_id,
        difficulty=payload.difficulty,
        points=points,
        flag=payload.flag,
        flag_format=payload.flag_format,
        target_type=payload.target_type,
        target_url=(payload.target_url or "").strip() if payload.target_type == "url" else "",
        author_name=payload.author_name or admin.username,
        created_by=admin.id,
        status=payload.status,
        order_index=payload.order_index,
        max_attempts=payload.max_attempts,
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    _log(db, f"Défi créé : {ch.title} ({ch.slug})", admin.username)
    db.commit()
    return _admin_out(db, ch)


@router.put("/challenges/{challenge_id}", response_model=ChallengeAdminOut)
def update_challenge(
    challenge_id: int,
    payload: ChallengeUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    ch = db.get(Challenge, challenge_id)
    if not ch or ch.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    data = payload.model_dump(exclude_unset=True)
    if "slug" in data or "title" in data:
        ch.slug = _unique_slug(db, data.get("slug"), data.get("title") or ch.title, exclude_id=ch.id)
    for field in ("title", "description", "course", "category_id", "difficulty", "points",
                  "flag", "flag_format", "target_type", "target_url",
                  "author_name", "status", "order_index", "max_attempts"):
        if field in data:
            setattr(ch, field, data[field])

    # Une cible de type « file » ne porte pas d'URL : on la vide explicitement.
    if ch.target_type != "url":
        ch.target_url = ""

    db.add(ch)
    db.commit()
    db.refresh(ch)
    _log(db, f"Défi modifié : {ch.title}", admin.username)
    db.commit()
    return _admin_out(db, ch)


@router.delete("/challenges/{challenge_id}", response_model=MessageOut)
def delete_challenge(
    challenge_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    ch = db.get(Challenge, challenge_id)
    if not ch or ch.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")
    ch.deleted_at = utcnow()
    ch.status = "hidden"
    db.add(ch)
    db.commit()
    _log(db, f"Défi supprimé : {ch.title}", admin.username)
    db.commit()
    return {"message": f"Défi « {ch.title} » supprimé."}


# ─────────────────────────────────────────────────────────────────────────
# Indices d'un défi
# ─────────────────────────────────────────────────────────────────────────
@router.post("/challenges/{challenge_id}/hints", response_model=MessageOut, status_code=201)
def add_hint(
    challenge_id: int,
    payload: HintIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    ch = db.get(Challenge, challenge_id)
    if not ch or ch.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")
    db.add(
        Hint(
            challenge_id=ch.id,
            content=payload.content,
            cost=payload.cost,
            order_index=payload.order_index,
        )
    )
    db.commit()
    return {"message": "Indice ajouté."}

@router.delete("/challenges/{challenge_id}/hints", response_model=MessageOut)
def clear_hints(
    challenge_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Retire TOUS les indices d'un défi.

    Utilisé par le formulaire d'édition quand la liste d'indices est
    resoumise : on repart d'une liste propre plutôt que de tenter de
    faire correspondre les anciens indices aux nouveaux.
    """
    ch = db.get(Challenge, challenge_id)
    if not ch or ch.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")
    n = db.query(Hint).filter(Hint.challenge_id == ch.id).delete(synchronize_session=False)
    db.commit()
    _log(db, f"Indices remplacés sur « {ch.title} » ({n} retiré(s))", admin.username)
    db.commit()
    return {"message": f"{n} indice(s) retiré(s)."}



# ─────────────────────────────────────────────────────────────────────────
# Fichiers d'un défi (cibles, artefacts, captures…)
# ─────────────────────────────────────────────────────────────────────────
# Le nom de fichier est réécrit côté serveur : le nom d'origine n'est JAMAIS
# utilisé comme chemin de disque (il peut contenir « ../ », des caractères
# exotiques ou des espaces). On ne garde que l'extension, et le nom stocké est
# un UUID — deux défis peuvent ainsi porter chacun un fichier « flag.txt ».
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 Mo par fichier


@router.post("/challenges/{challenge_id}/files", status_code=201)
async def upload_file(
    challenge_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Dépose un fichier (cible, archive, capture, script…) attaché au défi."""
    ch = db.get(Challenge, challenge_id)
    if not ch or ch.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    if not file.filename:
        raise HTTPException(status_code=400, detail="Fichier sans nom.")

    # Extension d'origine, bornée et normalisée.
    ext = Path(file.filename or "").suffix.lower()
    ext = "".join(c for c in ext if c.isalnum() or c == ".")[:16]

    dossier = Path(settings.files_dir) / f"challenge-{ch.id}"
    dossier.mkdir(parents=True, exist_ok=True)

    # Nom sur disque = UUID : jamais le nom d'origine.
    nom_stocke = f"{uuid.uuid4().hex}{ext}"
    chemin = dossier / nom_stocke

    taille = 0
    try:
        with chemin.open("wb") as sortie:
            # Lecture par blocs : un fichier de 50 Mo ne doit pas être chargé
            # entièrement en mémoire.
            while bloc := await file.read(1024 * 1024):
                taille += len(bloc)
                if taille > MAX_UPLOAD_BYTES:
                    sortie.close()
                    chemin.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"Fichier trop volumineux (max {MAX_UPLOAD_BYTES // (1024*1024)} Mo).",
                    )
                sortie.write(bloc)
    except HTTPException:
        raise
    except Exception:
        chemin.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Écriture du fichier impossible.")

    entree = ChallengeFile(
        challenge_id=ch.id,
        original_name=file.filename[:255],
        stored_name=nom_stocke,
        size=taille,
    )
    db.add(entree)
    db.commit()
    db.refresh(entree)

    _log(db, f"Fichier ajouté à « {ch.title} » : {entree.original_name}", admin.username)
    db.commit()

    return {"id": entree.id, "original_name": entree.original_name, "size": entree.size}


@router.delete("/challenges/{challenge_id}/files/{file_id}", response_model=MessageOut)
def delete_file(
    challenge_id: int,
    file_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Retire un fichier attaché (ligne en base + fichier sur disque)."""
    entree = db.get(ChallengeFile, file_id)
    if not entree or entree.challenge_id != challenge_id:
        raise HTTPException(status_code=404, detail="Fichier introuvable.")

    chemin = Path(settings.files_dir) / f"challenge-{challenge_id}" / entree.stored_name
    chemin.unlink(missing_ok=True)

    db.delete(entree)
    db.commit()
    return {"message": "Fichier retiré."}


# ─────────────────────────────────────────────────────────────────────────
# Utilisateurs
# ─────────────────────────────────────────────────────────────────────────
@router.get("/users", response_model=list[UserOut])
def admin_users(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    return db.query(User).order_by(User.points.desc(), User.username.asc()).all()


@router.put("/users/{user_id}/role", response_model=UserOut)
def set_role(
    user_id: int,
    payload: UserRoleUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    u.role = payload.role
    db.add(u)
    db.commit()
    db.refresh(u)
    # Changement de rôle = action la plus sensible (promotion admin) : on l'élève
    # au niveau « sécurité » avec l'IP, pour qu'elle saute aux yeux dans le journal.
    _log(db, f"Rôle de {u.username} défini à {payload.role}", admin.username,
         level="warning", source="securite", ip=client_key(request))
    db.commit()
    return u


@router.put("/users/{user_id}/status", response_model=UserOut)
def set_status(
    user_id: int,
    payload: UserStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    u.status = payload.status
    db.add(u)
    db.commit()
    db.refresh(u)
    _log(db, f"Statut de {u.username} défini à {payload.status}", admin.username,
         ip=client_key(request))
    db.commit()
    return u


@router.put("/users/{user_id}/username", response_model=UserOut)
def set_username(
    user_id: int,
    payload: UserUsernameUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Renomme un compte. Le nouveau pseudo doit être libre (insensible à la casse)."""
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    nouveau = payload.username
    if nouveau == u.username:
        return u
    pris = (
        db.query(User)
        .filter(func.lower(User.username) == nouveau.lower(), User.id != u.id)
        .first()
    )
    if pris:
        raise HTTPException(status_code=409, detail="Ce pseudo est déjà pris.")
    ancien = u.username
    u.username = nouveau
    db.add(u)
    db.commit()
    db.refresh(u)
    _log(db, f"Pseudo « {ancien} » renommé en « {nouveau} »", admin.username,
         ip=client_key(request))
    db.commit()
    return u


@router.post("/users/{user_id}/points", response_model=UserOut)
def adjust_points(
    user_id: int,
    payload: UserPointsAdjust,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Ajuste manuellement le score d'un joueur (pénalité / correction).
    Un `delta` négatif retire des points ; le score reste borné à 0."""
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    if u.role == "admin":
        raise HTTPException(status_code=400, detail="Les administrateurs n'ont pas de score.")
    # Plafond par action : borne les dégâts d'un compte admin compromis, et force
    # un gros ajustement légitime à se faire en plusieurs fois (chacune journalisée).
    if abs(payload.delta) > ADMIN_POINTS_MAX_DELTA:
        raise HTTPException(
            status_code=400,
            detail=f"Ajustement limité à ±{ADMIN_POINTS_MAX_DELTA} points par action.",
        )

    ip = client_key(request)
    avant = u.points
    u.points = max(0, u.points + payload.delta)
    applique = u.points - avant  # delta réellement appliqué (après bornage à 0)
    db.add(u)
    db.commit()
    db.refresh(u)

    motif = f" ({payload.reason.strip()})" if payload.reason.strip() else ""
    _log(
        db,
        f"Score de {u.username} ajusté de {applique:+d} pt(s) → {u.points}{motif}",
        admin.username,
        ip=ip,
    )
    # Alerte « sécurité » sur un ajustement important : ligne en warning pour
    # qu'elle ressorte dans le journal et qu'un admin la relise.
    if abs(applique) >= ADMIN_POINTS_ALERT_DELTA:
        _log(
            db,
            f"ALERTE — ajustement de score important {applique:+d} sur {u.username} "
            f"par {admin.username}",
            admin.username, level="warning", source="securite", ip=ip,
        )
    # On prévient le joueur de tout ajustement manuel de son score.
    if applique < 0:
        db.add(Notification(
            user_id=u.id,
            kind="score",
            title="Ajustement de votre score",
            message=f"Un organisateur a retiré {-applique} point(s). Nouveau score : {u.points}.{motif}",
            link="/classement/",
        ))
    elif applique > 0:
        db.add(Notification(
            user_id=u.id,
            kind="score",
            title="Ajustement de votre score",
            message=f"Un organisateur vous a attribué {applique} point(s). Nouveau score : {u.points}.{motif}",
            link="/classement/",
        ))
    db.commit()
    return u


# ─────────────────────────────────────────────────────────────────────────
# Soumissions (journal des flags tentés)
# ─────────────────────────────────────────────────────────────────────────
@router.get("/submissions", response_model=list[SubmissionOut])
def admin_submissions(
    limit: int = 200,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    rows = (
        db.query(Submission, User.username, Challenge.title, Challenge.slug)
        .join(User, User.id == Submission.user_id)
        .join(Challenge, Challenge.id == Submission.challenge_id)
        .order_by(Submission.submitted_at.desc())
        .limit(min(limit, 1000))
        .all()
    )
    return [
        SubmissionOut(
            id=s.id,
            challenge_id=s.challenge_id,
            challenge_title=ctitle,
            challenge_slug=cslug,
            user_id=s.user_id,
            username=uname,
            submitted_flag=s.submitted_flag,
            correct=s.correct,
            submitted_at=s.submitted_at,
        )
        for s, uname, ctitle, cslug in rows
    ]


# ─────────────────────────────────────────────────────────────────────────
# Journal
# ─────────────────────────────────────────────────────────────────────────
@router.get("/logs", response_model=list[LogOut])
def admin_logs(
    limit: int = 200,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    return (
        db.query(LogEntry)
        .order_by(LogEntry.created_at.desc())
        .limit(min(limit, 1000))
        .all()
    )


# ─────────────────────────────────────────────────────────────────────────
# Notifications — annonces diffusées à tous les joueurs
# ─────────────────────────────────────────────────────────────────────────
@router.post("/notifications", response_model=BroadcastResult, status_code=201)
def send_notification(
    payload: NotificationBroadcastIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Envoie une annonce (kind « announce ») à tous les joueurs actifs."""
    count, _ = broadcast(
        db, kind="announce",
        title=payload.title.strip(),
        message=payload.message.strip(),
        link=payload.link.strip(),
    )
    _log(db, f"Annonce envoyée à {count} joueur(s) : « {payload.title.strip()} »", admin.username, source="notification")
    db.commit()
    return BroadcastResult(recipients=count)


@router.get("/notifications", response_model=list[SentNotificationOut])
def sent_notifications(
    limit: int = 30,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Historique des annonces envoyées (regroupées par diffusion)."""
    rows = (
        db.query(
            Notification.created_at,
            Notification.kind,
            Notification.title,
            Notification.message,
            Notification.link,
            func.count(Notification.id).label("recipients"),
        )
        .filter(Notification.kind == "announce")
        .group_by(
            Notification.created_at, Notification.kind,
            Notification.title, Notification.message, Notification.link,
        )
        .order_by(Notification.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )
    return [
        SentNotificationOut(
            created_at=r.created_at, kind=r.kind, title=r.title,
            message=r.message, link=r.link, recipients=r.recipients,
        )
        for r in rows
    ]


# ─────────────────────────────────────────────────────────────────────────
# Sécurité — tentatives bloquées par l'anti-automatisation (par joueur)
# ─────────────────────────────────────────────────────────────────────────
@router.get("/antibot", response_model=list[SuspectOut])
def antibot_suspects(
    limit: int = 1000,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Joueurs épinglés par l'anti-bot, classés par nombre de tentatives bloquées."""
    logs = (
        db.query(LogEntry)
        .filter(LogEntry.source == "antibot")
        .order_by(LogEntry.created_at.desc())
        .limit(min(limit, 5000))
        .all()
    )
    agg: dict[str, dict] = {}
    for entry in logs:
        actor = entry.actor or "—"
        if actor not in agg:  # logs triés du plus récent au plus ancien
            agg[actor] = {"actor": actor, "attempts": 0, "last_at": entry.created_at, "last_message": entry.message}
        agg[actor]["attempts"] += 1
    return [
        SuspectOut(**v)
        for v in sorted(agg.values(), key=lambda x: x["attempts"], reverse=True)
    ]
