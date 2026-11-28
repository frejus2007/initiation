"""Validation serveur des flags dynamiques de mission."""
from __future__ import annotations

import hashlib
import hmac

from app.config import settings
from app.models import MISSION_FLAG_UNIQUE_HMAC, MISSION_FLAG_WIFI_HMAC, Mission, MissionFlagPolicy, User


def expected_flag(policy: MissionFlagPolicy, mission: Mission, user: User) -> str | None:
    secret = settings.pighack_wifi_secret
    if len(secret.encode()) < 32:
        return None
    if policy.mode == MISSION_FLAG_UNIQUE_HMAC:
        digest = hmac.new(secret.encode(), f"pighack-mission-v1|{mission.id}|{user.id}".encode(), hashlib.sha256).hexdigest()[:40]
        return f"PGH{{{digest}}}"
    if policy.mode != MISSION_FLAG_WIFI_HMAC:
        return None
    # Version 2 : l'identifiant DB est durable et n'est pas choisi par le
    # client. Le slug lie explicitement la clé WPA à sa mission.
    message = f"pighack-wifi-v2|PGH_2026_WIFI|{user.id}|{mission.slug}".encode()
    digest = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()[:48]
    return f"PGH2026{{{digest}}}"


def matches(policy: MissionFlagPolicy, mission: Mission, user: User, submitted: str) -> bool:
    expected = expected_flag(policy, mission, user)
    return expected is not None and hmac.compare_digest(expected, submitted.strip())
