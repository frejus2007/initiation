#!/usr/bin/env python3
"""Niveau 3 — vérification de mot de passe.

Le mot de passe du niveau a été haché (SHA-256) et figure ci-dessous.
Retrouvez-le, puis servez-vous en pour ouvrir l'archive chiffrée
`level3.flag.txt.enc` et lire le flag.
"""
import hashlib

HASH = "1c8bfe8f801d79745c4631d09fff36c82aa37fc4cce4fc946683d7b336b63032"


def check(candidate):
    return hashlib.sha256(candidate.encode()).hexdigest() == HASH


if __name__ == "__main__":
    print("Empreinte SHA-256 attendue :", HASH)
