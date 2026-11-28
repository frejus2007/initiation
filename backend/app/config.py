"""Configuration de la plateforme PIGHACK (lue depuis l'environnement).

Toutes les valeurs ont un défaut utilisable en développement local ; en
production, le fichier `.env.prod` les surcharge via docker compose.
"""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError:
        return default


class Settings:
    def __init__(self) -> None:
        # --- Base de données ---
        self.database_url: str = os.environ.get(
            "DATABASE_URL",
            "postgresql+psycopg://pighack:pighack@localhost:5432/pighack",
        )

        # --- Authentification ---
        self.secret_key: str = os.environ.get("SECRET_KEY", "dev-secret-change-me")
        self.algorithm: str = "HS256"
        # Portail admin : secret injecté par le reverse-proxy sur le SEUL hôte
        # admin (pigmin). Toute auth/action admin l'exige. Vide = garde désactivée
        # (fail-open, pour un déploiement en douceur — à renseigner en prod).
        self.admin_portal_secret: str = os.environ.get("ADMIN_PORTAL_SECRET", "")
        # 7 jours : un CTF interne n'a pas besoin de sessions courtes, et cela
        # évite de déconnecter les joueurs en pleine épreuve.
        self.access_token_expire_minutes: int = _int(
            "ACCESS_TOKEN_EXPIRE_MINUTES", 60 * 24 * 7
        )
        # Secret indépendant des JWT de portail : il est partagé seulement avec
        # le gateway terminal et n'est jamais livré au client.
        self.terminal_ticket_secret: str = os.environ.get("TERMINAL_TICKET_SECRET", "")
        # Partagé uniquement avec le gateway Wi-Fi : permet à la plateforme de
        # valider le flag WPA de la première mission sans exposer le secret au
        # client ou au dépôt. Vide = le seed de cette mission refuse de tourner.
        self.pighack_wifi_secret: str = os.environ.get("PIGHACK_WIFI_SECRET", "")

        # --- Stockage des fichiers de challenges ---
        self.files_dir: Path = Path(
            os.environ.get("FILES_DIR", str(BASE_DIR / "files"))
        )

        # --- Anti-abus sur les soumissions de flag ---
        # Nombre de soumissions autorisées par fenêtre glissante, par joueur.
        self.submit_max_attempts: int = _int("FLAG_SUBMIT_MAX_ATTEMPTS", 60)
        self.submit_window_seconds: int = _int("FLAG_SUBMIT_WINDOW_SECONDS", 60)

        # --- CORS ---
        raw_origins = os.environ.get(
            "ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        )
        self.allowed_origins: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]

        # --- Divers ---
        self.site_name: str = os.environ.get("SITE_NAME", "PIGHACK")
        self.seed_on_start: bool = _bool("SEED_ON_START", True)


settings = Settings()
