"""Publie la première mission officielle « Find Me » de manière idempotente."""
from __future__ import annotations

import hashlib
import hmac
import json

from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Category, Challenge, Mission, MissionChallenge, MissionFlagPolicy, MISSION_PUBLISHED, MISSION_FLAG_WIFI_HMAC

SSID = "PGH_2026_WIFI"
PLAYER = "player"
TEAM = "relay-team"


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
        mission = db.query(Mission).filter(Mission.slug == "find-me").first()
        if not mission:
            mission = Mission(
                slug="find-me", title="Find Me", author_name="Le_Geek",
                categories_json=json.dumps(["OSINT", "Linux Cracking"]),
                status=MISSION_PUBLISHED, order_index=1,
            )
            db.add(mission)
            db.flush()
        else:
            # Le seed peut corriger une publication interrompue sans modifier
            # les futures missions conçues par les organisateurs.
            mission.title = "Find Me"
            mission.author_name = "Le_Geek"
            mission.categories_json = json.dumps(["OSINT", "Linux Cracking"])
            mission.description = ""
            mission.status = MISSION_PUBLISHED
        policy = db.get(MissionFlagPolicy, mission.id)
        if not policy:
            db.add(MissionFlagPolicy(mission_id=mission.id, mode=MISSION_FLAG_WIFI_HMAC, flag_format="PGH2026{...}", points=100, max_attempts=25, target_type="simulator", target_url="pighack://mission/find-me"))
        db.commit()
        print("Mission Find Me publiée : défi Wi-Fi actif.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
