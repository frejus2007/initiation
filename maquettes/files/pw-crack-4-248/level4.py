#!/usr/bin/env python3
"""Niveau 4 — vérification de mot de passe.

Le mot de passe du niveau a été haché (SHA-256) et figure ci-dessous.
Retrouvez-le, puis servez-vous en pour ouvrir l'archive chiffrée
`level4.flag.txt.enc` et lire le flag.
"""
import hashlib

HASH = "a941a4c4fd0c01cddef61b8be963bf4c1e2b0811c037ce3f1835fddf6ef6c223"


def check(candidate):
    return hashlib.sha256(candidate.encode()).hexdigest() == HASH


if __name__ == "__main__":
    print("Empreinte SHA-256 attendue :", HASH)
