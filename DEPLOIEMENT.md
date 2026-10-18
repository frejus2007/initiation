# PIGHACK — Refonte Jeopardy (v2)

Plateforme CTF de type **Jeopardy**, solo, scoring statique, sans animation.
Inspirée de `beninctf` pour la partie technique (stack et rigueur), mais avec
une ergonomie de grille de jeu de télé et **aucune animation**.

---

## 1. Où ça tourne

| Service | Adresse | Port interne |
|---|---|---|
| Nouvelle plateforme (v2) | https://pighack.duckdns.org | `127.0.0.1:18003` (nginx) |
| Ancienne version (secours) | https://ancien.pighack.duckdns.org | `127.0.0.1:18001` |
| Challenge El Diez | https://eldiez.13.63.167.233.nip.io | `127.0.0.1:18120` |
| Challenge Passeur | https://passeur.13.63.167.233.nip.io | `127.0.0.1:18122` |

Code déployé dans `/home/ubuntu/pighackv2/` sur le VPS `13.63.167.233`.

> **⚠ Point d'attention HTTP/HTTPS**
> `edt-horizon` publie le port **80** de la machine (`0.0.0.0:80->8080`).
> Docker garde ce port, donc **tout le trafic HTTP** va à edt-horizon, quel que
> soit le nom de domaine. Caddy ne possède que le **443**.
> Conséquence : `http://eldiez...` affiche l'EDT, `https://eldiez...` affiche
> El Diez. Les challenges sont à utiliser **en HTTPS**.
> Résoudre cela demanderait de modifier la publication de port d'edt-horizon —
> ce qui n'a pas été fait, par consigne explicite.

---

## 2. Créer le premier administrateur

**Aucun compte administrateur n'existe.** C'est volontaire : un admin créé
dans le seed avec un mot de passe connu serait une faille de production.

```bash
ssh ubuntu@13.63.167.233
cd /home/ubuntu/pighackv2

# 1. créer le compte depuis le site (https://pighack.duckdns.org/inscription.html)

# 2. l'élever au rang admin
docker compose --env-file .env exec -T db psql -U pighack -d pighack \
  -c "UPDATE users SET role = 'admin' WHERE username = 'MON_PSEUDO';"
```

---

## 3. Architecture

```
pighackv2/
├── compose.yaml            # db (Postgres) + backend (FastAPI) + web (nginx)
├── .env                    # DB_PASSWORD, SECRET_KEY, ALLOWED_ORIGINS (chiffrés)
├── backend/                # API FastAPI
│   ├── app/
│   │   ├── main.py         # assemblage des routeurs + CORS
│   │   ├── models.py       # SQLAlchemy 2.0 (10 tables)
│   │   ├── schemas.py      # Pydantic v2 (le flag n'est JAMAIS public)
│   │   ├── security.py     # bcrypt + JWT (7 jours)
│   │   ├── deps.py         # get_current_user / get_current_admin
│   │   ├── auth/           # inscription, connexion, profil, mot de passe
│   │   ├── challenges/     # grille, détail, soumission, achat d'indice
│   │   ├── users/          # profil, stats, classement
│   │   ├── submissions/    # historique personnel
│   │   ├── admin/          # CRUD défis, utilisateurs, stats, journal
│   │   ├── settings_router.py
│   │   └── notifications_router.py
│   └── seed/challenges_seed.py   # 35 défis — idempotent, sans compte admin
├── web/                    # export statique Next.js (copie de frontend/out/)
└── nginx/default.conf      # sert web/, relaie /api, redirige les anciennes URL .html
```

**Stack** : FastAPI 0.115 · SQLAlchemy 2.0 · PostgreSQL 16 · nginx ·
Next.js 16 (export statique) + Tailwind 4 — aucun serveur Node en production.

Code source du front (local) :

```
frontend/
├── app/(site)/             # pages joueur : accueil, défis, défi, classement, profil…
├── app/admin/              # espace d'administration (garde admin côté client + API)
├── components/             # ui.tsx (design system), Header, Footer, icônes
├── lib/                    # api.ts (client), auth.tsx (session), types.ts, markdown.ts
├── public/                 # logo, favicon, image de partage
└── legacy-static/          # ancien front HTML natif, archivé (non déployé)
```

---

## 4. Contenu

- **35 défis** : Linux, Web, Forensic, Crypto, Réseau, Reverse, Pwn (5 chacun).
- **5 paliers** de points par catégorie : 100 / 200 / 300 / 400 / 500.
- **70 indices** (un gratuit, un payant sur chaque défi).
- Flags au format `PGH{...}`.
- Couleur d'accent par catégorie (`categories.accent`), pilotée par l'admin.

---

## 5. Règles de jeu implémentées

- **Solo** — pas d'équipe, pas de partage de points.
- **Scoring statique** — les points ne baissent pas quand un défi se résout.
  Un défi ne verse ses points **qu'une fois** par joueur.
- **Indices payants** — le coût est déduit **une seule fois** ; un indice
  gratuit ne fait jamais descendre le score ; le score ne descend pas sous 0.
- **Premier sang** — premier résolveur d'un défi, affiché sur la grille.
- **Indice interdit après résolution** — on ne vend pas une indice à quelqu'un
  qui a déjà trouvé le flag.

---

## 6. Commandes utiles

```bash
cd /home/ubuntu/pighackv2

docker compose --env-file .env ps
docker compose --env-file .env logs -f backend
docker compose --env-file .env up -d --build backend   # après un changement backend
docker compose --env-file .env exec -T db psql -U pighack -d pighack

# Réappliquer le seed (idempotent) :
docker compose --env-file .env exec -T backend python -m seed.challenges_seed
```

Le seed est **idempotent** : il ne crée les tables et les défis que s'ils
manquent. Il ne crée **aucun** compte administrateur.

---

## 7. Repli (retour à l'ancienne version)

L'ancien PIGHACK tourne toujours sur le port `18001`. Pour y revenir :

```bash
echo "S4HmEb69;" | sudo -S python3 - <<'PY'
p="/etc/caddy/Caddyfile"; s=open(p).read()
s = s.replace("""pighack.duckdns.org, www.pighack.duckdns.org {
	import autel
	reverse_proxy 127.0.0.1:18003""","""pighack.duckdns.org, www.pighack.duckdns.org {
	import autel
	header /assets/*.js Cache-Control "no-cache, must-revalidate"
	reverse_proxy 127.0.0.1:18001""")
open(p,"w").write(s)
PY
echo "S4HmEb69;" | sudo -S sh -c "caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && systemctl reload caddy"
```

Les sauvegardes du Caddyfile sont dans `/etc/caddy/Caddyfile.bak-*`.

---

## 8. Déploiement depuis la machine locale

```bash
cd /home/le_geek/Documents/initiation

# Backend
rsync -az --delete --exclude='.venv' --exclude='__pycache__' \
  backend/ ubuntu@13.63.167.233:/home/ubuntu/pighackv2/backend/

# Frontend : build puis envoi de l'export statique
(cd frontend && npm run build)
# --filter 'P _next/static/' : on garde les anciens fichiers JS. Un onglet
# resté ouvert pendant la mise à jour continue de fonctionner (sinon ses
# liens internes échouent sans message, faute de trouver ses fichiers).
rsync -az --delete --filter='P _next/static/' frontend/out/ ubuntu@13.63.167.233:/home/ubuntu/pighackv2/web/

# Config nginx (si modifiée) puis rechargement
rsync -az nginx/default.conf ubuntu@13.63.167.233:/home/ubuntu/pighackv2/nginx/default.conf
ssh ubuntu@13.63.167.233 'cd /home/ubuntu/pighackv2 && \
  docker compose --env-file .env exec -T web nginx -t && \
  docker compose --env-file .env exec -T web nginx -s reload'

# Rebuild + redémarrage
ssh ubuntu@13.63.167.233 'cd /home/ubuntu/pighackv2 && \
  docker compose --env-file .env up -d --build backend'
```

---

## 9. Points de vigilance

1. **`.env` contient `SECRET_KEY` et `DB_PASSWORD`** — ne jamais le versionner.
2. **CORS est ouvert (`ALLOWED_ORIGINS=*`)** : à restreindre au domaine réel
   maintenant que le déploiement est stabilisé.
3. **Pas d'application de_rate limit** sur `/auth/login` : à ajouter avant une
   ouverture publique (le champ `submit_max_attempts` du `config.py` est prévu
   mais non branché côté auth).
4. **Pas de réinitialisation de mot de passe par e-mail** — administration
   manuelle via `UPDATE users SET password_hash = ...`.
5. Les **fichiers de défis** ne sont pas encore gérés (pas d'upload) — les
   matériaux devront être déposés dans le volume `files_data`.