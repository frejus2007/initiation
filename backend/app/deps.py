"""Dépendances FastAPI partagées : utilisateur courant et contrôle d'accès."""
from __future__ import annotations

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import ROLE_ADMIN, STATUS_ACTIVE, STATUS_BANNED, User
from app.security import decode_access_token

# auto_error=False : on renvoie nous-mêmes un 401 homogène, plutôt que le 403
# par défaut de FastAPI quand l'en-tête Authorization est absent.
_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Authentification requise.",
    headers={"WWW-Authenticate": "Bearer"},
)


def _user_from_credentials(
    credentials: HTTPAuthorizationCredentials | None, db: Session
) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload:
        return None
    try:
        user_id = int(payload.get("sub", ""))
    except (TypeError, ValueError):
        return None
    user = db.get(User, user_id)
    if user is None:
        return None
    if user.status == STATUS_BANNED:
        # Compte banni : le jeton est valide, c'est l'accès qui est refusé.
        # On lève un 403 explicite, distinct du 401 « non connecté » — le
        # frontend affiche ainsi une page dédiée au bannissement.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ce compte a été banni de la plateforme.",
        )
    if user.status != STATUS_ACTIVE:
        return None
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """Utilisateur connecté, ou None. Pour les routes à contenu adaptatif."""
    return _user_from_credentials(credentials, db)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    user = _user_from_credentials(credentials, db)
    if user is None:
        raise _UNAUTHORIZED
    return user


def get_current_admin(
    request: Request, user: User = Depends(get_current_user)
) -> User:
    if user.role != ROLE_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès réservé aux administrateurs.",
        )
    # Portail obligatoire : l'en-tête secret n'est injecté QUE par le proxy sur
    # l'hôte admin dédié. Absent (ex. requête venue du site joueurs) → refus,
    # même avec un jeton admin volé. Garde désactivée si le secret n'est pas posé.
    if settings.admin_portal_secret and (
        request.headers.get("x-admin-portal", "") != settings.admin_portal_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès administrateur uniquement via le portail dédié.",
        )
    return user
