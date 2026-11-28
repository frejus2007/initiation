"""Modèle de données de PIGHACK — plateforme CTF type Jeopardy.

Principes de conception :

* **Solo.** Un joueur ne joue que pour lui-même ; il n'y a ni équipe, ni
  partage de points. Le classement est donc directement celui des utilisateurs.
* **Scoring statique.** Les points d'un défi sont fixés par l'organisateur et
  ne dépendent pas du nombre de résolutions (contrairement au scoring
  dynamique). Un indice débloqué retire son coût au total du joueur.
* **Résolution = une soumission correcte.** Un défi est résolu par un joueur
  dès qu'il a au moins une soumission correcte. Le « premier sang » est la
  première soumission correcte d'un défi, tous joueurs confondus.
"""
from __future__ import annotations

import datetime as dt

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# --- Valeurs énumérées (revalidées côté Pydantic) --------------------------

ROLE_USER = "user"
ROLE_ADMIN = "admin"

STATUS_ACTIVE = "active"
STATUS_BANNED = "banned"

CHALLENGE_ACTIVE = "active"
CHALLENGE_HIDDEN = "hidden"

DIFFICULTIES = ("easy", "medium", "hard", "insane")

DIFFICULTY_POINTS = {
    "easy": 100,
    "medium": 200,
    "hard": 300,
    "insane": 500,
}


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Category(Base):
    """Une catégorie = une colonne du tableau Jeopardy.

    Elle existe en table (et non comme simple chaîne sur le défi) parce que
    l'ordre des colonnes et leur libellé sont éditoriaux : l'organisateur
    doit pouvoir renommer « crypto » en « Cryptographie » et déplacer une
    colonne sans toucher aux défis.
    """

    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    # Couleur d'accent de la colonne (hex), pilotée par l'organisateur.
    accent: Mapped[str] = mapped_column(String(20), default="#22d3ee", server_default="#22d3ee")
    order_index: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    challenges: Mapped[list["Challenge"]] = relationship(back_populates="category")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # Total des points = somme des défis résolus − coût des indices révélés.
    # Dénormalisé pour que le classement soit une simple lecture triée ; il est
    # recalculé à chaque résolution et à chaque indice débloqué.
    points: Mapped[int] = mapped_column(Integer, default=0)
    role: Mapped[str] = mapped_column(String(20), default=ROLE_USER, index=True)
    status: Mapped[str] = mapped_column(String(20), default=STATUS_ACTIVE)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_login_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    submissions: Mapped[list["Submission"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    unlocked_hints: Mapped[list["UserHint"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Challenge(Base):
    __tablename__ = "challenges"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text, default="")
    course: Mapped[str] = mapped_column(Text, default="", server_default="")
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    difficulty: Mapped[str] = mapped_column(String(20), default="easy", index=True)
    points: Mapped[int] = mapped_column(Integer, default=100)
    # Le flag n'est JAMAIS renvoyé par l'API publique : il ne sort que par la
    # comparaison côté serveur dans submit_flag().
    flag: Mapped[str] = mapped_column(String(255), default="", server_default="")
    flag_format: Mapped[str] = mapped_column(
        String(100), default="PGH{...}", server_default="PGH{...}"
    )
    # Type de cible : `file` (artefact), `url` (service en ligne) ou
    # `simulator` (scène du client PIGHACK via un lien pighack://).
    target_type: Mapped[str] = mapped_column(
        String(10), default="file", server_default="file"
    )
    # Adresse de la cible, utilisée uniquement si target_type == "url".
    target_url: Mapped[str] = mapped_column(
        String(500), default="", server_default=""
    )
    # Nom d'auteur affiché publiquement (texte libre, saisi par l'organisateur).
    author_name: Mapped[str] = mapped_column(String(80), default="", server_default="")
    # Compte admin qui a enregistré le défi : c'est LUI qui reçoit les tickets
    # d'aide de ce défi (prioritaire sur le texte libre `author_name`).
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, default=None, index=True
    )
    status: Mapped[str] = mapped_column(
        String(20), default=CHALLENGE_ACTIVE, index=True
    )
    # Suppression logique : un défi n'est jamais effacé de la base tant que des
    # soumissions y font référence (intégrité du classement).
    deleted_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    order_index: Mapped[int] = mapped_column(Integer, default=1)
    # Limite de tentatives par joueur (None = illimité).
    max_attempts: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    category: Mapped["Category"] = relationship(back_populates="challenges")
    files: Mapped[list["ChallengeFile"]] = relationship(
        back_populates="challenge", cascade="all, delete-orphan"
    )
    hints: Mapped[list["Hint"]] = relationship(
        back_populates="challenge", cascade="all, delete-orphan", order_by="Hint.order_index"
    )
    submissions: Mapped[list["Submission"]] = relationship(
        back_populates="challenge", cascade="all, delete-orphan"
    )


class ChallengeFile(Base):
    """Fichier joint à un défi (artefact à analyser par le joueur)."""

    __tablename__ = "challenge_files"

    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(
        ForeignKey("challenges.id", ondelete="CASCADE"), index=True
    )
    original_name: Mapped[str] = mapped_column(String(255))
    stored_name: Mapped[str] = mapped_column(String(255))
    size: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    challenge: Mapped["Challenge"] = relationship(back_populates="files")


class Hint(Base):
    __tablename__ = "hints"

    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(
        ForeignKey("challenges.id", ondelete="CASCADE"), index=True
    )
    content: Mapped[str] = mapped_column(Text)
    # Points retirés au joueur qui révèle l'indice (0 = gratuit).
    cost: Mapped[int] = mapped_column(Integer, default=0)
    order_index: Mapped[int] = mapped_column(Integer, default=1)

    challenge: Mapped["Challenge"] = relationship(back_populates="hints")
    unlocks: Mapped[list["UserHint"]] = relationship(
        back_populates="hint", cascade="all, delete-orphan"
    )


class UserHint(Base):
    """Indice déjà débloqué par un joueur — le coût n'est payé qu'une fois."""

    __tablename__ = "user_hints"
    __table_args__ = (UniqueConstraint("user_id", "hint_id", name="uq_user_hint"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    hint_id: Mapped[int] = mapped_column(
        ForeignKey("hints.id", ondelete="CASCADE"), index=True
    )
    revealed_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship(back_populates="unlocked_hints")
    hint: Mapped["Hint"] = relationship(back_populates="unlocks")


class Submission(Base):
    """Tentative de flag. Une résolution = une ligne `correct=True`."""

    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    challenge_id: Mapped[int] = mapped_column(
        ForeignKey("challenges.id", ondelete="CASCADE"), index=True
    )
    submitted_flag: Mapped[str] = mapped_column(String(255))
    correct: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    submitted_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )

    user: Mapped["User"] = relationship(back_populates="submissions")
    challenge: Mapped["Challenge"] = relationship(back_populates="submissions")


class Setting(Base):
    """Paramètres clé/valeur de la plateforme, pilotés par l'administrateur.

    Clés utilisées : `challenges_open`, `registrations_open`,
    `scoreboard_public`, `countdown_target`, `rules`.
    """

    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="", server_default="")


class LogEntry(Base):
    """Journal d'événements consultable par l'organisateur."""

    __tablename__ = "logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    level: Mapped[str] = mapped_column(String(20), default="info", index=True)
    source: Mapped[str] = mapped_column(String(40), default="system")
    message: Mapped[str] = mapped_column(Text)
    actor: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class Notification(Base):
    """Notification individuelle (une ligne par destinataire)."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="info")
    title: Mapped[str] = mapped_column(String(150))
    message: Mapped[str] = mapped_column(Text, default="", server_default="")
    link: Mapped[str] = mapped_column(String(255), default="", server_default="")
    read_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )

    user: Mapped["User"] = relationship(back_populates="notifications")


# ---------------------------------------------------------------------------
# Campagne immersive / téléphone de jeu
# ---------------------------------------------------------------------------

class PlayerPhone(Base):
    """Identité du téléphone simulé attribuée une fois à chaque joueur.

    Ce n'est pas un numéro téléphonique réel : il n'est utilisé que par le
    simulateur PIGHACK et ne déclenche jamais de SMS/appel vers l'extérieur.
    """

    __tablename__ = "player_phones"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    phone_number: Mapped[str] = mapped_column(String(24), unique=True, index=True)
    device_name: Mapped[str] = mapped_column(
        String(80), default="RELAY One · PIGHACK Edition", server_default="RELAY One · PIGHACK Edition"
    )
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PlayerGameState(Base):
    """État narratif individuel, distinct du score et des flags CTF.

    Le client peut seulement signaler qu'il a rejoint la station Wi-Fi : cette
    information ouvre une scène, mais n'accorde aucun point et ne valide aucun
    challenge. Les étapes CTF sont toujours déduites des `Submission.correct`.
    """

    __tablename__ = "player_game_states"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    wifi_connected_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class PhoneOtpIssue(Base):
    """OTP fictif de campagne, haché, court et à usage unique.

    Ces codes n'ont aucune fonction d'authentification du portail. Ils servent
    uniquement aux mécanismes de mission (appels et dossiers simulés).
    """

    __tablename__ = "phone_otp_issues"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    purpose: Mapped[str] = mapped_column(String(80), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), index=True)
    consumed_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PlayerPhoneEvent(Base):
    """Trace les interactions narratives visibles par le joueur/admin."""

    __tablename__ = "player_phone_events"
    __table_args__ = (
        UniqueConstraint("user_id", "event_key", name="uq_player_phone_event"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    event_key: Mapped[str] = mapped_column(String(140))
    event_type: Mapped[str] = mapped_column(String(30), default="opened")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ---------------------------------------------------------------------------
# Missions et dépendances de challenges
# ---------------------------------------------------------------------------

MISSION_DRAFT = "draft"
MISSION_PUBLISHED = "published"


class Mission(Base):
    """Conteneur éditorial d'un ou plusieurs challenges liés.

    Une mission n'a pas de score propre : seuls ses challenges attribuent des
    points via les soumissions normales. `categories_json` est un tableau de
    tags (une mission peut être à la fois OSINT et Linux Cracking).
    """

    __tablename__ = "missions"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(150))
    author_name: Mapped[str] = mapped_column(String(80), default="")
    categories_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]")
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    status: Mapped[str] = mapped_column(String(20), default=MISSION_DRAFT, index=True)
    order_index: Mapped[int] = mapped_column(Integer, default=1)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MissionChallenge(Base):
    """Ordre et dépendance d'un challenge dans une mission."""

    __tablename__ = "mission_challenges"
    __table_args__ = (
        UniqueConstraint("mission_id", "challenge_id", name="uq_mission_challenge"),
        UniqueConstraint("mission_id", "order_index", name="uq_mission_challenge_order"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    mission_id: Mapped[int] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id", ondelete="CASCADE"), index=True)
    order_index: Mapped[int] = mapped_column(Integer, default=1)
    required: Mapped[bool] = mapped_column(Boolean, default=True)


MISSION_FLAG_WIFI_HMAC = "wifi_hmac"
MISSION_FLAG_UNIQUE_HMAC = "unique_hmac"


class MissionFlagPolicy(Base):
    """Politique de flag d'une mission, séparée de son contenu éditorial.

    Le mode ``wifi_hmac`` ne stocke aucun flag : le backend le dérive à partir
    d'un secret serveur partagé avec le gateway Wi-Fi et de l'identifiant du
    joueur. Chaque joueur possède donc une réponse différente.
    """

    __tablename__ = "mission_flag_policies"

    mission_id: Mapped[int] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), primary_key=True)
    mode: Mapped[str] = mapped_column(String(30), default=MISSION_FLAG_WIFI_HMAC)
    flag_format: Mapped[str] = mapped_column(String(100), default="PGH2026{...}")
    points: Mapped[int] = mapped_column(Integer, default=100)
    max_attempts: Mapped[int] = mapped_column(Integer, default=25)
    target_type: Mapped[str] = mapped_column(String(20), default="simulator")
    target_url: Mapped[str] = mapped_column(String(500), default="")


class MissionSubmission(Base):
    """Tentative de flag d'une mission ; même invariant que les challenges."""

    __tablename__ = "mission_submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    mission_id: Mapped[int] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    submitted_flag: Mapped[str] = mapped_column(String(255))
    correct: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    submitted_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# ---------------------------------------------------------------------------
# Tickets — support entre un joueur et l'administrateur choisi
# ---------------------------------------------------------------------------

TICKET_OPEN = "open"
TICKET_CLOSED = "closed"


class Ticket(Base):
    """Discussion privée entre un joueur et UN administrateur, sur un défi.

    Le joueur choisit l'administrateur (l'auteur du défi) à l'ouverture : la
    conversation lui est ensuite réservée — les autres administrateurs n'y ont
    pas accès. Seul l'administrateur peut fermer le ticket ; un ticket fermé
    n'accepte plus de message de part et d'autre (le joueur peut en rouvrir un
    autre s'il reste bloqué).

    Les horodatages de lecture (`last_read_admin_at`, `last_read_player_at`)
    portent la marque « lu / non lu » : un message de l'autre parti postérieur
    à la dernière lecture est non lu. C'est volontairement dérivé et non
    stocké par message : un seul champ par côté, pas d'état à réconcilier.
    """

    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(
        ForeignKey("challenges.id", ondelete="CASCADE"), index=True
    )
    player_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    admin_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(
        String(10), default=TICKET_OPEN, index=True
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )
    closed_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    closed_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, default=None
    )
    last_read_admin_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    last_read_player_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )

    challenge: Mapped["Challenge"] = relationship()
    player: Mapped["User"] = relationship(foreign_keys=[player_id])
    admin: Mapped["User"] = relationship(foreign_keys=[admin_id])
    messages: Mapped[list["TicketMessage"]] = relationship(
        back_populates="ticket", cascade="all, delete-orphan",
        order_by="TicketMessage.created_at",
    )


class TicketMessage(Base):
    """Un message du ticket — envoyé par le joueur ou par l'administrateur."""

    __tablename__ = "ticket_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(
        ForeignKey("tickets.id", ondelete="CASCADE"), index=True
    )
    sender_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )
    # Pièce jointe image (optionnelle). Le fichier est stocké sur disque sous
    # un nom UUID ; jamais le nom d'origine. Colonnes nullables : un message
    # peut être du texte seul, une image seule, ou les deux.
    image_stored: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    image_name: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    image_mime: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    image_size: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)

    ticket: Mapped["Ticket"] = relationship(back_populates="messages")
    sender: Mapped["User"] = relationship()
