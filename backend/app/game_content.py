"""Contenu canonique de la campagne PIGHACK « Opération Sillage ».

Le contenu reste déclaratif : les flags et la progression compétitive restent
dans les challenges classiques. Les slugs permettent aux organisateurs de
lier les dossiers publiés à la narration sans confiance accordée au desktop.
"""
from __future__ import annotations

CAMPAIGN_SLUG = "operation-sillage"
CAMPAIGN_TITLE = "Opération Sillage"
RELAY_NUMBER = "+229 01 71 20 26 06"

STEPS = (
    {
        "key": "relais-silencieux",
        "title": "Relais silencieux",
        "objective": "Rejoindre le point d’accès PGH_2026_WIFI et établir la liaison avec le relais.",
        "challenge_slug": None,
        "call": "La station est à vous. Retrouvez la clé du relais, connectez-vous, puis rappelez-moi.",
        "gallery": {"name": "IMG_2046_001.jpg", "caption": "Toit du relais — antenne directionnelle vers le canal 6.", "data": "BSSID noté sur le garde-corps : 02:11:22:33:44:55"},
    },
    {
        "key": "archive-kora",
        "title": "L’archive de Kora",
        "objective": "Analyser l’archive héritée et identifier la première trace laissée par Kora.",
        "challenge_slug": "archives-kora",
        "call": "Le relais répond. Kora a quitté une archive sur l’ancien serveur de sauvegarde. Ne la modifiez pas : copiez, vérifiez, analysez.",
        "gallery": {"name": "IMG_2046_014.jpg", "caption": "Baie de sauvegarde scellée.", "data": "Étiquette partiellement lisible : KORA / ARCHIVE / SHA-256 AVANT OUVERTURE"},
    },
    {
        "key": "miroir-portail",
        "title": "Le portail miroir",
        "objective": "Suivre la piste de l’archive jusqu’au portail de maintenance exposé par erreur.",
        "challenge_slug": "portail-miroir",
        "call": "L’archive pointe vers un portail de maintenance. Cartographiez ce qui est exposé avant de toucher à quoi que ce soit.",
        "gallery": {"name": "IMG_2046_021.jpg", "caption": "Badge visiteur de maintenance.", "data": "Au verso : maintenance.relay — les indices ne sont pas toujours dans le corps de la page."},
    },
    {
        "key": "otp-ombre",
        "title": "OTP dans l’ombre",
        "objective": "Reconstituer le mécanisme de vérification détourné par l’opérateur adverse.",
        "challenge_slug": "otp-ombre",
        "call": "Le portail mentionne une double vérification. Je vous envoie un OTP de mission sur le RELAY One : contrôlez son cycle de vie, pas seulement ses chiffres.",
        "gallery": {"name": "IMG_2046_032.jpg", "caption": "Écran d’authentification photographié trop vite.", "data": "Note manuscrite : code court, expiration courte, une seule consommation."},
    },
    {
        "key": "sillage-dns",
        "title": "Le sillage DNS",
        "objective": "Lire la capture et isoler l’exfiltration qui quitte encore le relais.",
        "challenge_slug": "sillage-dns",
        "call": "Le faux portail n’était qu’un leurre. La sortie est discrète : regardez les résolutions, les longueurs et le rythme.",
        "gallery": {"name": "IMG_2046_044.jpg", "caption": "Tableau des requêtes du relais.", "data": "Les noms très longs ne sont pas toujours des domaines innocents."},
    },
    {
        "key": "noeud-fantome",
        "title": "Le nœud fantôme",
        "objective": "Croiser tous les artefacts pour fermer le tunnel et remettre le relais sous contrôle.",
        "challenge_slug": "noeud-fantome",
        "call": "Vous avez la chaîne complète. Dernière étape : établissez la chronologie, identifiez le nœud et scellez le tunnel.",
        "gallery": {"name": "IMG_2046_051.jpg", "caption": "Aube sur le relais rétabli.", "data": "Un incident se clôt avec une chronologie vérifiable, pas avec une intuition."},
    },
)


def step_for_challenge(slug: str) -> dict | None:
    return next((step for step in STEPS if step.get("challenge_slug") == slug), None)
