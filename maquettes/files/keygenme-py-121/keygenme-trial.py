#!/usr/bin/env python3
"""keygenme-trial — générateur de clé (version d'essai).

Reconstituez la clé complète pour débloquer la version complète.
La clé a la forme  PGH{ <prefixe public><partie secrete> }.
Le programme ci-dessous verifie la partie secrete.
"""
import hashlib

# prefixe public de la cle (deja connu)
KEY_PREFIX = "PGH{cle_"
# fragment secret : il doit satisfaire la condition ci-dessous
CHECK_TARGET = "4c6a9fe9db0770e501b8fb3b0e4c5db9c82d93f6e4e78f28226fa178c1b96a72"


def check(secret):
    token = hashlib.sha256(secret.encode()).hexdigest()
    return token == CHECK_TARGET


if __name__ == "__main__":
    print("Prefixe :", KEY_PREFIX)
    print("Longueur de la partie secrete :", 12)
    print("Empreinte attendue pour la partie secrete :", CHECK_TARGET)
    print("Indice : la partie secrete est en minuscules.")
