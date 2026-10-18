#!/usr/bin/env python3
"""Niveau 1 — vérification de mot de passe.

Le mot de passe du niveau a été haché (SHA-256) et figure ci-dessous.
Retrouvez-le, puis servez-vous en pour ouvrir l'archive chiffrée
`level1.flag.txt.enc` et lire le flag.
"""
import hashlib

HASH = "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8"


def check(candidate):
    return hashlib.sha256(candidate.encode()).hexdigest() == HASH


if __name__ == "__main__":
    print("Empreinte SHA-256 attendue :", HASH)
