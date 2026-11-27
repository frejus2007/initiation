"""Limitation de débit en mémoire, par adresse IP.

Protège les endpoints sensibles (connexion, inscription, soumission de flag)
contre la force brute et le spam. L'état vit dans le processus : suffisant pour
une instance unique, et sans dépendance externe.

Deux notions distinctes :

* **fenêtre glissante** — « au plus N tentatives par periode », utilisée sur la
  connexion. Une série de tentatives est bloquée dès que le compteur dépasse N
  dans la fenetre, et se libere progressivement.
* **delai progressif** — chaque echec ajoute un temps d'attente croissant, ce
  qui rend une attaque automatisee impraticable.

Les compteurs sont cleans periodiquement pour eviter que la table ne grossisse
indefiniment avec des adresses ephemeres.
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict


class RateLimiter:
    """Compteur de tentatives par clé, sur fenêtre glissante."""

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> list[float]:
        """Ne garde que les tentatives encore dans la fenêtre."""
        cutoff = now - self.window
        kept = [t for t in self._hits.get(key, []) if t > cutoff]
        if kept:
            self._hits[key] = kept
        else:
            self._hits.pop(key, None)
        return kept

    def hit(self, key: str) -> bool:
        """Enregistre une tentative. Renvoie False si le plafond est atteint."""
        now = time.monotonic()
        with self._lock:
            kept = self._prune(key, now)
            if len(kept) >= self.limit:
                return False
            kept.append(now)
            self._hits[key] = kept
            return True

    def remaining(self, key: str) -> int:
        """Tentatives restantes avant blocage."""
        now = time.monotonic()
        with self._lock:
            kept = self._prune(key, now)
            return max(0, self.limit - len(kept))

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


class Backoff:
    """Délai croissant après N échecs, remis à zéro après une réussite.

    `delay(nb_echecs)` renvoie un nombre de secondes croissant mais plafonné.
    """

    def __init__(self, base: float = 1.0, factor: float = 2.0, ceiling: float = 30.0) -> None:
        self.base = base
        self.factor = factor
        self.ceiling = ceiling
        self._fails: dict[str, int] = defaultdict(int)
        self._lock = threading.Lock()

    def record_failure(self, key: str) -> int:
        with self._lock:
            self._fails[key] += 1
            return self._fails[key]

    def reset(self, key: str) -> None:
        with self._lock:
            self._fails.pop(key, None)

    def delay(self, key: str) -> float:
        with self._lock:
            n = self._fails.get(key, 0)
        if n <= 0:
            return 0.0
        return min(self.ceiling, self.base * (self.factor ** (n - 1)))


# --- Limiteurs de la plateforme -------------------------------------------

# Connexion : seuls les ÉCHECS sont comptés, pour ne pas bloquer une salle de
# TP entière derrière la même IP de sortie.
# - 20 échecs par 5 minutes et par IP (force brute depuis une machine) ;
# - 10 échecs par 15 minutes et par identifiant (attaque répartie sur un compte).
login_limiter = RateLimiter(limit=20, window_seconds=300)
login_account_limiter = RateLimiter(limit=10, window_seconds=900)

# Inscription : 5 comptes par heure et par IP (évite le remplissage de la base).
register_limiter = RateLimiter(limit=5, window_seconds=3600)

# Soumission de flag PAR JOUEUR : 20 essais par minute. On ne limite PAS par IP :
# toute l'école est souvent derrière une seule adresse (NAT), ce qui punirait
# tous les joueurs. Une cadence de 20/min par compte reste large pour un humain
# mais bloque un script qui enchaîne les flags.
submit_user_limiter = RateLimiter(limit=20, window_seconds=60)

# Achat d'indice PAR JOUEUR : 10 par minute. Acheter un indice est une action
# rare (elle coûte des points) ; un humain n'en enchaîne jamais dix à la minute.
# Budget distinct de la soumission de flag pour ne pas mélanger les deux cadences.
reveal_user_limiter = RateLimiter(limit=10, window_seconds=60)

# (conservé) Soumission de flag : 40 essais par minute et par IP.
# Au-delà du quota global d'un CTF, un joueur teste rarement plus de
# quelques dizaines de flags à la seconde ; cela bloque le script de
# dictionary sans gêner le joueur qui avance normalement.
submit_limiter = RateLimiter(limit=40, window_seconds=60)


def client_key(request) -> str:
    """Clé d'identification d'un appelant.

    On privilégie le premier `X-Forwarded-For` : la plateforme passe derrière
    Caddy, donc l'IP de connexion est celle du reverse-proxy et serait
    partagée par tous les joueurs.
    """
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    real = request.headers.get("x-real-ip", "")
    if real:
        return real.strip()
    return request.client.host if request.client else "inconnu"