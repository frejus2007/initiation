"""Routeur notifications — cloche du joueur connecté.

Routes :
* GET  /api/notifications          → liste des notifications du joueur
* POST /api/notifications/{id}/read → marquer une notification comme lue
* POST /api/notifications/read-all → tout marquer comme lu
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Notification, User
from app.schemas import NotificationOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    limit: int = 50,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )


@router.get("/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.read_at.is_(None))
        .count()
    )
    return {"count": n}


@router.post("/{notification_id}/read", response_model=NotificationOut)
def mark_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification introuvable.")
    if n.read_at is None:
        import datetime as dt

        n.read_at = dt.datetime.now(dt.timezone.utc)
        db.add(n)
        db.commit()
        db.refresh(n)
    return n


@router.post("/read-all")
def mark_all_read(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    import datetime as dt

    now = dt.datetime.now(dt.timezone.utc)
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.read_at.is_(None))
        .all()
    )
    for n in rows:
        n.read_at = now
        db.add(n)
    db.commit()
    return {"message": f"{len(rows)} notification(s) marquée(s) comme lue(s)."}