"""Point d'entrée de l'API FastAPI — PIGHACK Jeopardy V2."""
from __future__ import annotations

import os
from contextlib import contextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import engine, get_db, Base
from app.config import settings

# Import de tous les routeurs — chaque module exporte un objet « router »
from app.auth.router import router as auth_router
from app.users.router import router as users_router
from app.challenges.router import router as challenges_router
from app.submissions.router import router as submissions_router
from app.admin.router import router as admin_router
from app.settings_router import router as settings_router
from app.notifications_router import router as notifications_router
from app.tickets_router import router as tickets_router
from app.terminal_router import router as terminal_router
from app.ai_policy_router import router as ai_policy_router
from app.game_router import router as game_router
from app.missions_router import router as missions_router
from app.admin_missions_router import router as admin_missions_router


# ---------------------------------------------------------------------------
# Base de données : création des tables au premier démarrage (dev only)
# ---------------------------------------------------------------------------

@contextmanager
def create_tables():
    """Crée toutes les tables SQLAlchemy si elles n'existent pas."""
    Base.metadata.create_all(bind=engine)
    yield


# ---------------------------------------------------------------------------
# Application FastAPI
# ---------------------------------------------------------------------------

app = FastAPI(
    title="PIGHACK API — Jeopardy",
    description="Plateforme CTF type Jeopardy — solo, scoring statique, indices payants, first blood.",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS : autoriser les origines configurées (dev: localhost:3000 ; prod: nip.io)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inclusion de tous les routeurs
app.include_router(auth_router, prefix="/api", tags=["auth"])
app.include_router(users_router, prefix="/api", tags=["users"])
app.include_router(challenges_router, prefix="/api", tags=["challenges"])
app.include_router(submissions_router, prefix="/api", tags=["submissions"])
app.include_router(admin_router, prefix="/api", tags=["admin"])
app.include_router(settings_router, prefix="/api", tags=["settings"])
app.include_router(notifications_router, prefix="/api", tags=["notifications"])
app.include_router(tickets_router, prefix="/api", tags=["tickets"])
app.include_router(terminal_router, prefix="/api", tags=["terminal"])
app.include_router(ai_policy_router, prefix="/api", tags=["ai-policy"])
app.include_router(game_router, prefix="/api", tags=["game"])
app.include_router(missions_router, prefix="/api", tags=["missions"])
app.include_router(admin_missions_router, prefix="/api", tags=["admin-missions"])


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.get("/api/health", tags=["santé"])
def health():
    return {"status": "ok", "service": "pighack-api"}


# ---------------------------------------------------------------------------
# Racine (renvoie vers la docs ou un message simple)
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return {"message": "Bienvenue sur PIGHACK API", "docs": "/docs"}
