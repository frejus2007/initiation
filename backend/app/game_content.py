"""Contenu canonique de la campagne PIGHACK « Opération Sillage ».

Le contenu reste déclaratif : les flags et la progression compétitive restent
dans les challenges classiques. Les slugs permettent aux organisateurs de
lier les dossiers publiés à la narration sans confiance accordée au desktop.
"""
from __future__ import annotations

# Le contenu des missions vient désormais de la base administrable. Ce module
# ne contient plus de scénario imposé ; il ne fournit que les constantes du
# téléphone de simulation.
CAMPAIGN_SLUG = "missions"
CAMPAIGN_TITLE = "Missions PIGHACK"
RELAY_NUMBER = "+229 01 71 20 26 06"

STEPS: tuple[dict, ...] = ()
