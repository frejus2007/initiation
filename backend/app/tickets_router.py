"""Routeur tickets — support privé entre un joueur et l'administrateur choisi.

Règles d'accès (appliquées à CHAQUE lecture, pas seulement à l'affichage) :

* un ticket n'est visible que par son joueur et par l'administrateur qui lui
  a été assigné — les autres administrateurs sont rejetés comme un inconnu ;
* seul l'administrateur assigné peut fermer un ticket ;
* un ticket fermé n'accepte plus de message (le joueur peut en ouvrir un
  autre) ;
* l'ouverture exige un administrateur EXISTANT et réellement admin : la liste
  déroulante ne peut pas être trompée par un id forgé.

Le « non lu » est dérivé des horodatages de lecture (`last_read_admin_at` /
`last_read_player_at`) : un message de l'autre camp postérieur à la dernière
lecture est non lu. Lire un ticket met à jour la marque du lecteur.
"""
from __future__ import annotations

import datetime as dt

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.antibot import automation_reason
from app.organizer import resolve_organizer
from app.config import settings
from app.database import get_db
from app.deps import get_current_admin, get_current_user
from app.models import (
    Notification,
    ROLE_ADMIN,
    TICKET_CLOSED,
    TICKET_OPEN,
    Challenge,
    LogEntry,
    Ticket,
    TicketMessage,
    User,
    utcnow,
)
from app.rate_limit import client_key
from app.schemas import (
    AdminOption,
    TicketCreate,
    TicketDetailOut,
    TicketMessageOut,
    TicketOut,
    TicketReply,
)
from app.security_rate import message_limiter  # léger plafond anti-spam

router = APIRouter(prefix="/tickets", tags=["tickets"])

MAX_OPEN_TICKETS_PER_PLAYER = 5
MAX_MESSAGES_PER_TICKET = 200


# ─────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────


def _unread_count(ticket: Ticket, *, as_admin: bool) -> int:
    """Messages de l'autre camp non encore lus par le lecteur."""
    last_read = (
        ticket.last_read_admin_at if as_admin else ticket.last_read_player_at
    )
    n = 0
    for m in ticket.messages:
        if m.sender_id == (ticket.admin_id if as_admin else ticket.player_id):
            continue  # ses propres messages sont toujours « lus »
        if last_read is None or m.created_at > last_read:
            n += 1
    return n


def _last_message(ticket: Ticket) -> TicketMessage | None:
    return ticket.messages[-1] if ticket.messages else None


def _to_out(ticket: Ticket, *, as_admin: bool) -> TicketOut:
    last = _last_message(ticket)
    return TicketOut(
        id=ticket.id,
        challenge_id=ticket.challenge_id,
        challenge_title=ticket.challenge.title if ticket.challenge else "",
        challenge_slug=ticket.challenge.slug if ticket.challenge else "",
        player_id=ticket.player_id,
        player_username=ticket.player.username if ticket.player else "",
        admin_id=ticket.admin_id,
        admin_username=ticket.admin.username if ticket.admin else "",
        organizer_display=(
            (ticket.challenge.author_name if ticket.challenge and ticket.challenge.author_name else None)
            or (ticket.admin.username if ticket.admin else "")
        ),
        status=ticket.status,
        created_at=ticket.created_at,
        closed_at=ticket.closed_at,
        unread=_unread_count(ticket, as_admin=as_admin),
        last_message_at=last.created_at if last else None,
        last_message_excerpt=(last.content[:120] if last else ""),
    )


def _load_ticket(db: Session, ticket_id: int) -> Ticket:
    ticket = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.challenge),
            joinedload(Ticket.player),
            joinedload(Ticket.admin),
            joinedload(Ticket.messages),
        )
        .filter(Ticket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    return ticket


def _authorize(ticket: Ticket, user) -> bool:
    """Le joueur propriétaire ou l'admin assigné — personne d'autre."""
    return user.id in (ticket.player_id, ticket.admin_id)


def _mark_read(ticket: Ticket, *, as_admin: bool) -> None:
    now = utcnow()
    if as_admin:
        ticket.last_read_admin_at = now
    else:
        ticket.last_read_player_at = now


def _notify(db: Session, user_id: int, *, title: str, message: str, link: str) -> None:
    """Notification ciblée (le broadcast exclut les admins : on insère direct)."""
    db.add(Notification(
        user_id=user_id, kind="ticket", title=title,
        message=message, link=link, created_at=utcnow(),
    ))


# ─────────────────────────────────────────────────────────────────────────
# Côté joueur
# ─────────────────────────────────────────────────────────────────────────


@router.get("/admins", response_model=list[AdminOption])
def list_admins(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Liste des administrateurs pour la liste déroulante d'ouverture."""
    rows = (
        db.query(User.id, User.username)
        .filter(User.role == ROLE_ADMIN, User.status == "active")
        .order_by(User.username.asc())
        .all()
    )
    return [AdminOption(id=r.id, username=r.username) for r in rows]


@router.get("/mine", response_model=list[TicketOut])
def my_tickets(db: Session = Depends(get_db), user=Depends(get_current_user)):
    tickets = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.challenge), joinedload(Ticket.player),
            joinedload(Ticket.admin), joinedload(Ticket.messages),
        )
        .filter(Ticket.player_id == user.id)
        .order_by(Ticket.created_at.desc())
        .all()
    )
    return [_to_out(t, as_admin=False) for t in tickets]


@router.post("", response_model=TicketDetailOut, status_code=201)
def open_ticket(
    payload: TicketCreate,
    request: Request,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    # Garde anti-automatisation : l'ouverture vient du site, dans un navigateur.
    reason = automation_reason(request)
    if reason:
        raise HTTPException(status_code=403, detail="Action réservée au site.")
    if not message_limiter.hit(f"open:{user.id}:{client_key(request)}"):
        raise HTTPException(status_code=429, detail="Trop de demandes. Réessayez dans une minute.")

    challenge = db.get(Challenge, payload.challenge_id)
    if not challenge or challenge.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Défi introuvable.")

    # L'organisateur attitré du défi (le compte qui l'a enregistré) est imposé :
    # le choix du joueur est ignoré quand il existe. On ne retombe sur l'id
    # fourni que pour les défis sans organisateur identifiable.
    admin = resolve_organizer(db, challenge)
    if admin is None:
        admin = db.get(User, payload.admin_id) if payload.admin_id else None
        # La liste déroulante propose des admins : on refuse tout id forgé qui
        # ne serait pas un administrateur actif — sinon le ticket partirait dans
        # le vide ou, pire, viserait un simple joueur.
        if not admin or admin.role != ROLE_ADMIN or admin.status != "active":
            raise HTTPException(status_code=400, detail="Administrateur introuvable.")

    # Garde-fou anti-spam : pas dix tickets ouverts en parallèle sur le même
    # défi par le même joueur.
    open_here = (
        db.query(Ticket)
        .filter(
            Ticket.player_id == user.id,
            Ticket.challenge_id == challenge.id,
            Ticket.admin_id == admin.id,
            Ticket.status == TICKET_OPEN,
        )
        .count()
    )
    if open_here:
        raise HTTPException(
            status_code=409,
            detail="Vous avez déjà un ticket ouvert avec cet administrateur sur ce défi.",
        )
    total_open = (
        db.query(Ticket).filter(Ticket.player_id == user.id, Ticket.status == TICKET_OPEN).count()
    )
    if total_open >= MAX_OPEN_TICKETS_PER_PLAYER:
        raise HTTPException(
            status_code=409,
            detail=f"Vous avez déjà {MAX_OPEN_TICKETS_PER_PLAYER} tickets ouverts. Fermez-en un avant d'en ouvrir un autre.",
        )

    now = utcnow()
    ticket = Ticket(
        challenge_id=challenge.id,
        player_id=user.id,
        admin_id=admin.id,
        status=TICKET_OPEN,
        created_at=now,
        # Le message d'ouverture est écrit par le joueur : il est « lu » de
        # son point de vue dès la création.
        last_read_player_at=now,
    )
    db.add(ticket)
    db.flush()
    db.add(TicketMessage(ticket_id=ticket.id, sender_id=user.id, content=payload.content))
    _notify(
        db, admin.id,
        title=f"Nouveau ticket — {challenge.title}",
        message=f"{user.username} vous a ouvert un ticket sur « {challenge.title} ».",
        link=f"/admin/tickets/?id={ticket.id}",
    )
    db.add(LogEntry(level="info", source="tickets",
                    message=f"Ticket #{ticket.id} ouvert par {user.username} sur « {challenge.title} » → {admin.username}",
                    actor=user.username))
    db.commit()
    db.refresh(ticket)
    return _detail(ticket, as_admin=False)


def _msg_out(m: TicketMessage, ticket: Ticket) -> TicketMessageOut:
    return TicketMessageOut(
        id=m.id,
        sender_id=m.sender_id,
        sender_username=m.sender.username if m.sender else "?",
        from_admin=(m.sender_id == ticket.admin_id),
        content=m.content,
        created_at=m.created_at,
        has_image=bool(m.image_stored),
        image_name=m.image_name,
        image_mime=m.image_mime,
    )


def _detail(ticket: Ticket, *, as_admin: bool) -> TicketDetailOut:
    base = _to_out(ticket, as_admin=as_admin)
    return TicketDetailOut(
        **base.model_dump(),
        messages=[_msg_out(m, ticket) for m in ticket.messages],
    )


@router.get("/{ticket_id}", response_model=TicketDetailOut)
def get_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    ticket = _load_ticket(db, ticket_id)
    if not _authorize(ticket, user):
        # 404 plutôt que 403 : ne pas confirmer l'existence d'un ticket privé.
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    as_admin = user.id == ticket.admin_id
    # On sérialise AVANT de marquer lu : sinon le « non lu » affiché serait
    # toujours 0 — le compteur serait écrasé par la lecture qui le déclenche.
    detail = _detail(ticket, as_admin=as_admin)
    _mark_read(ticket, as_admin=as_admin)
    db.commit()
    return detail


@router.post("/{ticket_id}/messages", response_model=TicketMessageOut, status_code=201)
def reply(
    ticket_id: int,
    payload: TicketReply,
    request: Request,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    reason = automation_reason(request)
    if reason:
        raise HTTPException(status_code=403, detail="Action réservée au site.")
    if not message_limiter.hit(f"msg:{user.id}:{client_key(request)}"):
        raise HTTPException(status_code=429, detail="Trop de messages. Réessayez dans une minute.")

    ticket = _load_ticket(db, ticket_id)
    if not _authorize(ticket, user):
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    if ticket.status == TICKET_CLOSED:
        raise HTTPException(status_code=409, detail="Ce ticket est fermé.")
    if len(ticket.messages) >= MAX_MESSAGES_PER_TICKET:
        raise HTTPException(status_code=409, detail="Ce ticket a atteint la limite de messages.")

    as_admin = user.id == ticket.admin_id
    message = TicketMessage(ticket_id=ticket.id, sender_id=user.id, content=payload.content.strip())
    db.add(message)
    db.flush()

    if as_admin:
        _notify(db, ticket.player_id,
                title=f"Réponse — {ticket.challenge.title}",
                message=f"L'administrateur {user.username} a répondu à votre ticket.",
                link=f"/defi/?slug={ticket.challenge.slug}")
    else:
        _notify(db, ticket.admin_id,
                title=f"Nouveau message — {ticket.challenge.title}",
                message=f"{user.username} a écrit dans le ticket.",
                link=f"/admin/tickets/?id={ticket.id}")

    db.commit()
    db.refresh(message)
    db.refresh(message.sender)
    return _msg_out(message, ticket)


# ── Pièces jointes image ──────────────────────────────────────────────────
# Formats autorisés (images + documents) et plafond de taille. Le nom sur
# disque est un UUID : on ne fait jamais confiance au nom d'origine.
ATTACH_MIMES = {                       # type MIME connu -> extension
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "text/markdown": ".md",
    "text/x-markdown": ".md",
}
# Repli par extension : les navigateurs ne fournissent souvent AUCUN type MIME
# fiable pour .md (parfois text/plain, parfois vide) — on valide alors sur le nom.
EXT_MIME = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".gif": "image/gif", ".webp": "image/webp", ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".md": "text/markdown", ".markdown": "text/markdown",
}
MAX_IMAGE_BYTES = 15 * 1024 * 1024  # 15 Mo (images et documents)


@router.post("/{ticket_id}/attachments", response_model=TicketMessageOut, status_code=201)
async def attach_image(
    ticket_id: int,
    request: Request,
    file: UploadFile = File(...),
    caption: str = Form(""),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    reason = automation_reason(request)
    if reason:
        raise HTTPException(status_code=403, detail="Action réservée au site.")
    if not message_limiter.hit(f"img:{user.id}:{client_key(request)}"):
        raise HTTPException(status_code=429, detail="Trop de messages. Réessayez dans une minute.")

    raw = (file.content_type or "").lower()
    fext = Path(file.filename or "").suffix.lower()
    if fext == ".jpeg":
        fext = ".jpg"
    if fext == ".markdown":
        fext = ".md"
    ext = ATTACH_MIMES.get(raw) or (fext if fext in EXT_MIME else None)
    if not ext:
        raise HTTPException(
            status_code=400,
            detail="Format non autorisé (images, PDF, Word .doc/.docx, Markdown .md).",
        )
    # Type MIME fiable à stocker/servir (repli sur l'extension si le navigateur
    # n'en fournit pas, fréquent pour .md).
    mime = raw if raw in ATTACH_MIMES else EXT_MIME.get(ext, "application/octet-stream")

    ticket = _load_ticket(db, ticket_id)
    if not _authorize(ticket, user):
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    if ticket.status == TICKET_CLOSED:
        raise HTTPException(status_code=409, detail="Ce ticket est fermé.")
    if len(ticket.messages) >= MAX_MESSAGES_PER_TICKET:
        raise HTTPException(status_code=409, detail="Ce ticket a atteint la limite de messages.")

    # Lecture bornée : on s'arrête dès le dépassement, sans charger un fichier
    # géant en mémoire.
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"Fichier trop volumineux (max {MAX_IMAGE_BYTES // (1024 * 1024)} Mo).",
        )
    if not data:
        raise HTTPException(status_code=400, detail="Fichier vide.")

    dossier = Path(settings.files_dir) / "tickets" / f"ticket-{ticket.id}"
    dossier.mkdir(parents=True, exist_ok=True)
    nom_stocke = f"{uuid.uuid4().hex}{ext}"
    (dossier / nom_stocke).write_bytes(data)

    orig = (file.filename or f"fichier{ext}").strip()[:200]
    as_admin = user.id == ticket.admin_id
    message = TicketMessage(
        ticket_id=ticket.id,
        sender_id=user.id,
        content=(caption or "").strip()[:4000],
        image_stored=nom_stocke,
        image_name=orig,
        image_mime=mime,
        image_size=len(data),
    )
    db.add(message)
    db.flush()

    if as_admin:
        _notify(db, ticket.player_id,
                title=f"Réponse — {ticket.challenge.title}",
                message=f"L'administrateur {user.username} a envoyé une pièce jointe.",
                link=f"/defi/?slug={ticket.challenge.slug}")
    else:
        _notify(db, ticket.admin_id,
                title=f"Nouveau message — {ticket.challenge.title}",
                message=f"{user.username} a envoyé une pièce jointe dans le ticket.",
                link=f"/admin/tickets/?id={ticket.id}")

    db.commit()
    db.refresh(message)
    db.refresh(message.sender)
    return _msg_out(message, ticket)


@router.get("/{ticket_id}/attachments/{message_id}")
def get_attachment(
    ticket_id: int,
    message_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Sert l'image d'un message — réservé au joueur et à l'admin assigné."""
    ticket = _load_ticket(db, ticket_id)
    if not _authorize(ticket, user):
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    message = next(
        (m for m in ticket.messages if m.id == message_id and m.image_stored), None
    )
    if message is None:
        raise HTTPException(status_code=404, detail="Pièce jointe introuvable.")
    chemin = Path(settings.files_dir) / "tickets" / f"ticket-{ticket.id}" / message.image_stored
    if not chemin.is_file():
        raise HTTPException(status_code=404, detail="Pièce jointe introuvable.")
    return FileResponse(
        chemin,
        media_type=message.image_mime or "application/octet-stream",
        filename=message.image_name or "image",
    )


# ─────────────────────────────────────────────────────────────────────────
# Côté administrateur
# ─────────────────────────────────────────────────────────────────────────


@router.get("/admin/list", response_model=list[TicketOut])
def admin_tickets(
    filter: str = "all",  # all | unread | open | closed
    db: Session = Depends(get_db),
    admin=Depends(get_current_admin),
):
    """Tickets ASSIGNÉS à cet administrateur — jamais ceux d'un collègue."""
    q = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.challenge), joinedload(Ticket.player),
            joinedload(Ticket.admin), joinedload(Ticket.messages),
        )
        .filter(Ticket.admin_id == admin.id)
        .order_by(Ticket.created_at.desc())
    )
    tickets = q.all()

    out = []
    for t in tickets:
        item = _to_out(t, as_admin=True)
        if filter == "unread" and item.unread == 0:
            continue
        if filter == "open" and t.status != TICKET_OPEN:
            continue
        if filter == "closed" and t.status != TICKET_CLOSED:
            continue
        out.append(item)
    return out


@router.post("/{ticket_id}/close", response_model=TicketOut)
def close_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    admin=Depends(get_current_admin),
):
    """Fermeture : SEUL l'administrateur assigné, jamais le joueur."""
    ticket = _load_ticket(db, ticket_id)
    if ticket.admin_id != admin.id:
        # Même un autre administrateur ne ferme pas le ticket d'un collègue :
        # la discussion est privée par admin, la clôture l'est aussi.
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    if ticket.status == TICKET_CLOSED:
        raise HTTPException(status_code=409, detail="Ticket déjà fermé.")

    ticket.status = TICKET_CLOSED
    ticket.closed_at = utcnow()
    ticket.closed_by = admin.id
    _notify(db, ticket.player_id,
            title=f"Ticket fermé — {ticket.challenge.title}",
            message=f"L'administrateur {admin.username} a clôturé votre ticket. Vous pouvez en ouvrir un nouveau si besoin.",
            link=f"/defi/?slug={ticket.challenge.slug}")
    db.add(LogEntry(level="info", source="tickets",
                    message=f"Ticket #{ticket.id} fermé par {admin.username}", actor=admin.username))
    db.commit()
    db.refresh(ticket)
    return _to_out(ticket, as_admin=True)