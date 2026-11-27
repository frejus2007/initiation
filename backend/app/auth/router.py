"""Routeur authentification — inscription / connexion / profil / mot de passe.

Dépendances : fastapi, sqlalchemy, bcrypt, pydantic, app.* (models, schemas, deps).
Le serveur renvoie toujours un `access_token` ; le client stocke le jeton en
`localStorage` et l'utilise via l'en-tête `Authorization: Bearer <token>`.
"""
from __future__ import annotations

import bcrypt

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_current_admin
from app.config import settings
from app.rate_limit import client_key, login_account_limiter, login_limiter
from app.models import LogEntry, User, ROLE_USER, ROLE_ADMIN, STATUS_ACTIVE, STATUS_BANNED
from app.schemas import (
    RegisterIn, LoginIn, TokenOut, UserOut,
    PasswordChange, PasswordResetAdmin, MessageOut, UserPublicOut,
)
from app.antibot import automation_reason
from app.security import verify_password, hash_password, create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


# ─────────────────────────────────────────────────────────────────────────
# Inscription
# ─────────────────────────────────────────────────────────────────────────
@router.post("/register", response_model=TokenOut, status_code=201)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    if db.query(User).filter((User.username == payload.username) | (User.email == payload.email)).first():
        raise HTTPException(status_code=400, detail="Identifiant ou e-mail déjà utilisé.")
    h = hash_password(payload.password)
    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=h,
        role=ROLE_USER,
        status=STATUS_ACTIVE,
        points=0,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.username, user.role)
    return {"access_token": token, "token_type": "bearer"}


# ─────────────────────────────────────────────────────────────────────────
# Connexion
# ─────────────────────────────────────────────────────────────────────────
@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)):
    # Anti-automatisation : la connexion doit venir d'un navigateur sur le site,
    # pour que les agents ne puissent pas s'authentifier par script avec les
    # identifiants confiés par un joueur.
    reason = automation_reason(request)
    # Le client desktop est une station PIGHACK officielle ; son Chromium
    # charge un fichier local et ne peut donc pas envoyer Sec-Fetch-Site=site.
    # L'exemption ne donne aucun accès sans mot de passe valide et est limitée
    # à l'endpoint de connexion (pas aux soumissions ou aux indices).
    if request.headers.get("x-pighack-desktop") == "1":
        reason = None
    if reason:
        db.add(LogEntry(
            level="warning", source="antibot",
            message=f"Connexion bloquée — {reason}",
            actor=payload.identifier.strip()[:50],
        ))
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La connexion doit se faire depuis le site, dans un navigateur.",
        )
    ident = payload.identifier.strip()
    ip_key = client_key(request)
    account_key = ident.lower()
    # Plafond atteint : on refuse AVANT de vérifier le mot de passe, sinon un
    # attaquant pourrait continuer à tester des mots de passe malgré le 429.
    if not login_limiter.remaining(ip_key) or not login_account_limiter.remaining(account_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop de tentatives de connexion. Réessayez dans quelques minutes.",
            headers={"Retry-After": "300"},
        )
    u = db.query(User).filter(
        (User.username == ident) | (User.email == ident)
    ).first()
    if not u or not verify_password(payload.password, u.password_hash):
        login_limiter.hit(ip_key)
        login_account_limiter.hit(account_key)
        raise HTTPException(status_code=401, detail="Identifiants incorrects.")
    # Un compte banni n'obtient aucun jeton : on refuse avant l'émission, avec
    # un 403 explicite pour que le frontend affiche la page de bannissement.
    if u.status == STATUS_BANNED:
        raise HTTPException(
            status_code=403, detail="Ce compte a été banni de la plateforme."
        )
    # Un administrateur ne peut se connecter QUE depuis le portail admin dédié
    # (en-tête secret injecté par le proxy sur ce seul hôte). Depuis le site
    # joueurs, l'en-tête est absent → on refuse, même avec les bons identifiants.
    if u.role == ROLE_ADMIN and settings.admin_portal_secret and (
        request.headers.get("x-admin-portal", "") != settings.admin_portal_secret
    ):
        db.add(LogEntry(
            level="warning", source="securite",
            message=f"Connexion admin refusée hors portail — {u.username} "
                    f"[IP {client_key(request)}]",
            actor=u.username,
        ))
        db.commit()
        raise HTTPException(
            status_code=403,
            detail="Connexion administrateur uniquement via le portail dédié.",
        )
    token = create_access_token(u.id, u.username, u.role)
    return {"access_token": token, "token_type": "bearer"}


# ─────────────────────────────────────────────────────────────────────────
# Utilisateur courant
# ─────────────────────────────────────────────────────────────────────────
@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


# ─────────────────────────────────────────────────────────────────────────
# Mot de passe (utilisateur connecté)
# ─────────────────────────────────────────────────────────────────────────
@router.put("/me/password", response_model=MessageOut)
def change_password(
    form: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    if not verify_password(form.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect.")
    user.password_hash = hash_password(form.new_password)
    db.add(user)
    db.commit()
    return {"message": "Mot de passe mis à jour."}


# ─────────────────────────────────────────────────────────────────────────
# Mot de passe (admin pour un autre utilisateur)
# ─────────────────────────────────────────────────────────────────────────
@router.post("/{user_id}/password", response_model=MessageOut)
def admin_reset_password(
    user_id: int, form: PasswordResetAdmin, request: Request,
    admin: User = Depends(get_current_admin), db: Session = Depends(get_db)
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    target.password_hash = hash_password(form.new_password)
    db.add(target)
    # Action très sensible (réinitialiser le mot de passe d'un compte, admin
    # compris) : on la journalise au niveau « sécurité » avec l'IP. Avant, elle
    # ne laissait AUCUNE trace.
    db.add(LogEntry(
        level="warning", source="securite",
        message=f"Mot de passe de {target.username} réinitialisé par un admin "
                f"[IP {client_key(request)}]",
        actor=admin.username,
    ))
    db.commit()
    return {"message": f"Mot de passe de {target.username} réinitialisé par l'admin."}


# ─────────────────────────────────────────────────────────────────────────
# Profil public
# ─────────────────────────────────────────────────────────────────────────
@router.get("/{user_id}/profile", response_model=UserPublicOut)
def user_profile(user_id: int, db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    return UserPublicOut(id=u.id, username=u.username, points=u.points, created_at=u.created_at)
