#!/usr/bin/env python3
"""Niveau 5 — vérification de mot de passe.

Le mot de passe du niveau a été haché (SHA-256) et figure ci-dessous.
Retrouvez-le, puis servez-vous en pour ouvrir l'archive chiffrée
`level5.flag.txt.enc` et lire le flag.
"""
import hashlib

HASH = "e4ad93ca07acb8d908a3aa41e920ea4f4ef4f26e7f86cf8291c5db289780a5ae"


def check(candidate):
    return hashlib.sha256(candidate.encode()).hexdigest() == HASH


if __name__ == "__main__":
    print("Empreinte SHA-256 attendue :", HASH)
