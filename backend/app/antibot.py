"""Garde anti-automatisation pour les actions sensibles (soumission de flag,
achat d'indice).

Principe : une vraie action de jeu vient d'un `fetch` émis par une page du site
dans un navigateur. Les navigateurs envoient alors les en-têtes `Sec-Fetch-*`
(et `Origin`) — ce que les bibliothèques HTTP des agents IA (python-requests,
httpx, aiohttp, node-fetch, Go-http-client, curl…) n'émettent pas. On exige donc
ces signaux : un agent qui rejoue l'API avec le jeton volé du joueur est rejeté.

Limite assumée : un agent qui pilote un VRAI navigateur sur le site reste
difficile à distinguer d'un humain. Cette garde arrête le cas courant (appel
direct de l'API), pas l'automatisation pilotée par navigateur — que l'on gêne
par ailleurs (blocage d'user-agents, limitation de débit, journalisation).
"""
from __future__ import annotations

import os
from urllib.parse import urlparse

ALLOWED_ORIGIN_HOSTS = {
    h.strip().lower()
    for h in os.environ.get(
        "BROWSER_ORIGIN_HOSTS",
        "pighack.duckdns.org,www.pighack.duckdns.org,localhost,127.0.0.1",
    ).split(",")
    if h.strip()
}

# Signatures d'outils non-navigateurs (agents, scripts, headless déclarés).
BOT_SIGNS = (
    "python-requests", "httpx", "aiohttp", "urllib", "curl", "wget", "scrapy",
    "go-http-client", "node-fetch", "axios", "okhttp", "java/", "libwww",
    "headlesschrome", "phantomjs", "selenium", "playwright", "puppeteer",
    "bot", "crawl", "spider", "gptbot", "claudebot", "anthropic", "openai",
    "perplexity",
)


def automation_reason(request) -> str | None:
    """Renvoie la raison si la requête trahit une automatisation, sinon None.

    Couvre aussi les agents pilotant un navigateur (Chromium headless, Selenium,
    Playwright, Puppeteer…), qui sont la vraie faille des gardes basées sur les
    seuls en-têtes de navigateur.
    """
    ua = (request.headers.get("user-agent") or "").lower()

    # 1) User-agent d'outil / navigateur headless déclaré.
    if any(b in ua for b in BOT_SIGNS):
        return "user-agent automatisé"

    # 2) Drapeau posé par le frontend quand il détecte navigator.webdriver ou
    #    les marqueurs Selenium/Puppeteer/Playwright/Phantom dans la page.
    if (request.headers.get("x-ph-auto") or "") == "1":
        return "navigateur piloté (webdriver)"

    # 3) Doit ressembler à un fetch émis par une page du site.
    sfs = (request.headers.get("sec-fetch-site") or "").lower()
    if sfs in ("same-origin", "same-site"):
        return None
    # Repli navigateurs anciens (Safari < 16.4) : Origin du site + UA Mozilla.
    host = (urlparse(request.headers.get("origin", "")).hostname or "").lower()
    if host in ALLOWED_ORIGIN_HOSTS and "mozilla" in ua:
        return None
    return "hors navigateur (pas de Sec-Fetch)"


def is_browser_request(request) -> bool:
    """Vrai si la requête vient bien d'un navigateur humain sur le site."""
    return automation_reason(request) is None
