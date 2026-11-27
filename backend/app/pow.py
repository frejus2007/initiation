"""Preuve de travail (proof-of-work) pour la soumission de flag.

Pourquoi : les gardes basées sur des en-têtes (Sec-Fetch…) sont contournables —
un script peut forger n'importe quel en-tête. Ici, chaque soumission doit être
accompagnée de la solution d'un petit casse-tête :

  * le serveur émet un *défi* signé (HMAC), à usage unique et à durée de vie
    courte, lié au joueur ;
  * le client doit trouver un `nonce` tel que
    `sha256(challenge + ":" + nonce)` commence par N bits à zéro ;
  * le serveur vérifie la signature, la fraîcheur, l'unicité et la difficulté.

Un script qui rejoue une requête capturée échoue (défi à usage unique + expiré).
Pour soumettre en masse, il doit refaire tout le cycle (demander un défi frais,
dépenser du CPU) à chaque flag — coûteux, et combiné à la limite par joueur,
l'automatisation devient impraticable.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import threading
import time

from app.config import settings

# Nombre de bits de tête à zéro exigés. ~17 ≈ 130 k hachages (~0,3 s en JS),
# imperceptible pour un humain qui soumet un flag de temps en temps.
POW_BITS = int(os.environ.get("POW_BITS", "17"))
POW_TTL = int(os.environ.get("POW_TTL", "180"))  # secondes de validité d'un défi

_used: dict[str, float] = {}
_lock = threading.Lock()


def _secret() -> bytes:
    return settings.secret_key.encode()


def _prune(now: float) -> None:
    for k, exp in list(_used.items()):
        if exp < now:
            _used.pop(k, None)


def make_challenge(user_id: int) -> dict:
    """Émet un défi signé pour ce joueur."""
    nonce = secrets.token_hex(12)
    exp = int(time.time()) + POW_TTL
    payload = f"{user_id}.{nonce}.{exp}"
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()[:24]
    return {"challenge": f"{payload}.{sig}", "bits": POW_BITS}


def _leading_zero_bits(b: bytes) -> int:
    n = 0
    for byte in b:
        if byte == 0:
            n += 8
            continue
        n += 8 - byte.bit_length()
        break
    return n


def verify(challenge: str, solution: str, user_id: int) -> bool:
    """Vérifie signature, fraîcheur, unicité et difficulté d'une solution."""
    if not challenge or not solution:
        return False
    parts = challenge.split(".")
    if len(parts) != 4:
        return False
    uid, nonce, exp_s, sig = parts
    try:
        if int(uid) != user_id or int(exp_s) < int(time.time()):
            return False
    except ValueError:
        return False
    payload = f"{uid}.{nonce}.{exp_s}"
    expected = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()[:24]
    if not hmac.compare_digest(expected, sig):
        return False
    digest = hashlib.sha256(f"{challenge}:{solution}".encode()).digest()
    if _leading_zero_bits(digest) < POW_BITS:
        return False
    # Usage unique : on retient la signature (clé courte) jusqu'à expiration.
    now = time.time()
    with _lock:
        _prune(now)
        if sig in _used:
            return False
        _used[sig] = int(exp_s)
    return True
