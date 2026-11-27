# Opération Sillage — campagne canonique PIGHACK

## Principe

Un incident a laissé le relais PIGHACK sur un segment isolé. **Kora**, ancienne
opératrice, a séparé les traces de l'incident entre le réseau, une archive,
un portail de maintenance et une exfiltration DNS. Le joueur est envoyé sur
une station RELAY OS ; son téléphone RELAY One est son canal personnel avec le
relais.

Le portail demeure l'autorité : un flag correct dans `submissions` est la seule
source de vérité pour les points et la progression CTF. Le simulateur ne peut
jamais valider un flag ou modifier le score ; il présente les appareils,
artefacts, briefings et accès de mission.

## Déroulement

| Étape | Scène / mécanique | Dossier portail à associer | Résultat narratif |
|---|---|---|---|
| 0. Relais silencieux | Scanner, terminal et connexion à `PGH_2026_WIFI`; appel au Relais | Aucun flag | Le canal sécurisé est établi. |
| 1. L'archive de Kora | Galerie du téléphone + archive à traiter en forensics | `archives-kora` | La piste mène au portail de maintenance. |
| 2. Le portail miroir | Navigateur/DevTools et analyse Web autorisée | `portail-miroir` | Le mécanisme de vérification est identifié. |
| 3. OTP dans l'ombre | SMS fictif à usage unique, expiration et vérification dans le téléphone | `otp-ombre` | La chaîne d'authentification est reconstruite. |
| 4. Le sillage DNS | PCAP dans le terminal, rythme et labels DNS | `sillage-dns` | Le nœud d'exfiltration est isolé. |
| 5. Le nœud fantôme | Corrélation des artefacts et chronologie | `noeud-fantome` | Le tunnel est fermé et le relais restauré. |

Les slugs sont volontairement stables : les organisateurs créent les défis avec
ces slugs et les publient lorsqu'ils ont leurs artefacts/labs prêts. Une étape
non publiée reste visible dans le téléphone comme briefing mais ne génère aucun
point fictif.

## Contrat d'intégration

1. Créer le défi depuis `pigmin`, sélectionner **Scène simulateur** comme
   cible et renseigner `pighack://mission/operation-sillage?step=<clé>`.
2. Le portail joueur affiche **Ouvrir dans le simulateur PIGHACK**. Dans
   l'Electron officiel, ce lien ouvre la vue Mission/RELAY One ; il n'exécute
   aucun shell ni script issu de la page.
3. Le téléphone appelle `GET /api/game/session` avec le JWT joueur : le serveur
   crée une identité persistante, par exemple `PGH-000042` et
   `+229 01 10 00 00 42`.
4. Après une connexion Wi-Fi validée par le gateway, le desktop notifie
   `POST /api/game/events/wifi-connected`. Cette information ne confère ni
   flag, ni score, ni droit supplémentaire au portail.
5. Les appels passent exclusivement par `POST /api/game/phone/dial`. Le numéro
   du Relais est `+229 01 71 20 26 06`; les autres numéros restent dans le
   réseau simulé. Aucun appel/SMS réel n'est émis.
6. Un OTP de mission est généré côté serveur, limité à cinq minutes et cinq
   essais, haché en base et consommé une seule fois. Il est indépendant de
   l'authentification PIGHACK.

## Règles de conception des futurs défis

- Une information donnée par appel ou galerie doit orienter une analyse, pas
  contenir un flag nu.
- Les fichiers, PCAP, images et audios de mission doivent être servis comme
  artefacts contrôlés par le portail, jamais depuis un chemin local du client.
- Toute condition qui affecte score, flag, accès à un lab ou progression CTF
  est vérifiée côté serveur; le desktop est uniquement une interface.
- Les fonctions Web/OTP suivent les invariants : expiration, usage unique,
  limite de tentatives et journalisation. Les numéros et messages sont de la
  fiction de jeu, jamais des données de téléphonie réelle.
