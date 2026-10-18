#!/usr/bin/env python3
"""Niveau 2 — vérification de mot de passe.

Le mot de passe du niveau a été haché (SHA-256) et figure ci-dessous.
Retrouvez-le, puis servez-vous en pour ouvrir l'archive chiffrée
`level2.flag.txt.enc` et lire le flag.
"""
import hashlib

HASH = "04e77bf8f95cb3e1a36a59d1e93857c411930db646b46c218a0352e432023cf2"


def check(candidate):
    return hashlib.sha256(candidate.encode()).hexdigest() == HASH


if __name__ == "__main__":
    print("Empreinte SHA-256 attendue :", HASH)
