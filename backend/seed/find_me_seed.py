"""Publie la première mission officielle « Find Me » de manière idempotente."""
from __future__ import annotations

import hashlib
import hmac
import json

from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Category, Challenge, Mission, MissionChallenge, MISSION_PUBLISHED

SSID = "PGH_2026_WIFI"
PLAYER = "player"
TEAM = "relay-team"


def wifi_flag() -> str:
    secret = settings.pighack_wifi_secret
    if len(secret.encode()) < 32:
        raise RuntimeError("PIGHACK_WIFI_SECRET (32 octets min.) est requis pour publier Find Me.")
    message = f"pighack-wifi-v1|{SSID}|{PLAYER}|{TEAM}".encode()
    return f"PGH2026{{{hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()[:48]}}}"


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()
    try:
        category = db.query(Category).filter(Category.slug == "linux-cracking").first()
        if not category:
            category = Category(
                slug="linux-cracking", name="Linux Cracking",
                description="Investigation système, capture et récupération de secrets.",
                accent="#51d9f5", order_index=1,
            )
            db.add(category)
            db.flush()
        challenge = db.query(Challenge).filter(Challenge.slug == "find-me-wifi").first()
        if not challenge:
            challenge = Challenge(
                slug="find-me-wifi", title="Find Me", category_id=category.id,
                difficulty="easy", points=100, flag=wifi_flag(), flag_format="PGH2026{...}",
                target_type="simulator", target_url="pighack://mission/find-me?challenge=find-me-wifi",
                author_name="Le_Geek", status="active", max_attempts=25,
                description=(
                    "Le point d’accès `PGH_2026_WIFI` protège la première piste. "
                    "Analysez l’environnement de la station, récupérez la clé WPA2 puis "
                    "soumettez **exactement** cette clé comme flag."
                ),
                course=(
                    "## Méthode\n"
                    "Identifiez le réseau et son BSSID, travaillez sur une capture autorisée, "
                    "puis vérifiez le format de la clé récupérée avant toute soumission.\n\n"
                    "La clé WPA est le flag de ce défi ; elle ne doit jamais être devinée ni brute-force hors du lab."
                ),
            )
            db.add(challenge)
            db.flush()
        mission = db.query(Mission).filter(Mission.slug == "find-me").first()
        if not mission:
            mission = Mission(
                slug="find-me", title="Find Me", author_name="Le_Geek",
                categories_json=json.dumps(["OSINT", "Linux Cracking"]),
                status=MISSION_PUBLISHED, order_index=1,
            )
            db.add(mission)
            db.flush()
        link = db.query(MissionChallenge).filter(
            MissionChallenge.mission_id == mission.id, MissionChallenge.challenge_id == challenge.id
        ).first()
        if not link:
            db.add(MissionChallenge(mission_id=mission.id, challenge_id=challenge.id, order_index=1, required=True))
        db.commit()
        print("Mission Find Me publiée : défi Wi-Fi actif.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
