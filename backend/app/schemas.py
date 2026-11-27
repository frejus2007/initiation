"""Schémas Pydantic d'entrée/sortie de l'API PIGHACK.

Règle de sécurité centrale : le `flag` d'un défi n'apparaît dans AUCUN schéma
public. Il n'existe que dans `ChallengeAdminOut` (réservé aux administrateurs).
"""
from __future__ import annotations

import datetime as dt

import re

from pydantic import BaseModel, ConfigDict, Field, field_validator

# ---------------------------------------------------------------------------
# Adresse e-mail
# ---------------------------------------------------------------------------
#
# On n'utilise volontairement PAS `pydantic.EmailStr` : son validateur
# s'appuie sur `email_validator`, qui REFUSE les domaines à usage réservé ou
# spécial (.local, .test, .example, .invalid, localhost…). Or les comptes de
# la plateforme sont internes et utilisent `@pighack.local` : avec EmailStr,
# la simple lecture du profil (`GET /api/auth/me`) renvoyait une erreur 500
# et la connexion devenait impossible.
#
# On contrôle donc la FORME de l'adresse (exactement une seule « @ », pas
# d'espace, parties non vides, longueur bornée) sans rien interdire au
# niveau du domaine : c'est la plateforme qui décide de ses suffixes.

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_email(value: str) -> str:
    v = (value or "").strip().lower()
    if not v:
        raise ValueError("L'adresse e-mail est obligatoire.")
    if len(v) > 255:
        raise ValueError("Adresse e-mail trop longue.")
    if not _EMAIL_RE.match(v):
        raise ValueError("Adresse e-mail invalide.")
    return v


# ---------------------------------------------------------------------------
# Authentification
# ---------------------------------------------------------------------------


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        return _validate_email(v)

    @field_validator("username")
    @classmethod
    def _clean_username(cls, v: str) -> str:
        v = v.strip()
        if not v.replace("_", "").replace("-", "").isalnum():
            raise ValueError(
                "Le pseudo ne peut contenir que des lettres, chiffres, « _ » et « - »."
            )
        return v


class LoginIn(BaseModel):
    identifier: str = Field(min_length=1, description="Pseudo ou adresse e-mail")
    password: str = Field(min_length=1)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------------------------------------------------------------------------
# Utilisateurs
# ---------------------------------------------------------------------------


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    # Sortie seule : aucune revalidation. Revalider ici ferait echouer la
    # reponse sur les adresses internes (@pighack.local).
    email: str
    points: int
    role: str
    status: str
    created_at: dt.datetime
    last_login_at: dt.datetime | None = None


class UserPublicOut(BaseModel):
    """Profil public d'un joueur (pas d'e-mail : donnée privée)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    points: int
    created_at: dt.datetime


class UserUpdate(BaseModel):
    email: str | None = Field(default=None, min_length=3, max_length=255)
    username: str | None = Field(default=None, min_length=3, max_length=50)

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str | None) -> str | None:
        return None if v is None else _validate_email(v)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)


class PasswordResetAdmin(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


class UserStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|banned)$")


class UserRoleUpdate(BaseModel):
    role: str = Field(pattern="^(user|admin)$")


class UserUsernameUpdate(BaseModel):
    username: str = Field(min_length=3, max_length=50)

    @field_validator("username")
    @classmethod
    def _clean(cls, v: str) -> str:
        v = v.strip()
        if not v.replace("_", "").replace("-", "").isalnum():
            raise ValueError("Le pseudo ne peut contenir que des lettres, chiffres, « _ » et « - ».")
        return v


class UserPointsAdjust(BaseModel):
    # Ajustement manuel du score par un admin. Négatif pour retirer des points
    # (pénalité / correction). Le score ne descend jamais sous 0.
    delta: int = Field(ge=-1_000_000, le=1_000_000)
    reason: str = Field(default="", max_length=200)


# ---------------------------------------------------------------------------
# Catégories
# ---------------------------------------------------------------------------


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    description: str
    accent: str = "#22d3ee"
    order_index: int


class CategoryIn(BaseModel):
    slug: str = Field(min_length=2, max_length=60)
    name: str = Field(min_length=2, max_length=80)
    description: str = ""
    accent: str = Field(default="#22d3ee", max_length=20)
    order_index: int = 1

    @field_validator("slug")
    @classmethod
    def _slugify(cls, v: str) -> str:
        v = v.strip().lower().replace(" ", "-")
        if not v.replace("-", "").isalnum():
            raise ValueError("Identifiant de catégorie invalide.")
        return v


# ---------------------------------------------------------------------------
# Fichiers et indices
# ---------------------------------------------------------------------------


class FileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    original_name: str
    size: int


class HintOut(BaseModel):
    """Indice vu par un joueur : le contenu n'est présent que s'il l'a révélé."""

    id: int
    cost: int
    order_index: int
    revealed: bool
    content: str | None = None


class HintIn(BaseModel):
    content: str = Field(min_length=1)
    cost: int = Field(default=0, ge=0)
    order_index: int = 1


# ---------------------------------------------------------------------------
# Défis
# ---------------------------------------------------------------------------


class ChallengeListItem(BaseModel):
    """Vignette du tableau Jeopardy (aucune donnée sensible)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    title: str
    category_id: int
    category_slug: str = ""
    category_name: str = ""
    category_accent: str = "#22d3ee"
    difficulty: str
    points: int
    author_name: str
    solved: bool = False
    solve_count: int = 0
    hint_count: int = 0
    file_count: int = 0
    first_blood: str | None = None


class ChallengeDetailOut(ChallengeListItem):
    description: str
    course: str = ""
    flag_format: str
    target_type: str = "file"
    target_url: str = ""
    hints: list[HintOut] = []
    files: list[FileOut] = []
    attempts_used: int = 0
    max_attempts: int | None = None
    # Organisateur attitré du défi (reçoit les tickets d'aide). None = le joueur
    # choisit lui-même parmi la liste des organisateurs.
    organizer_id: int | None = None
    organizer_username: str | None = None


class ChallengeAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    title: str
    description: str
    course: str = ""
    category_id: int
    category_name: str = ""
    difficulty: str
    points: int
    flag: str
    flag_format: str
    target_type: str = "file"
    target_url: str = ""
    author_name: str
    status: str
    order_index: int
    max_attempts: int | None = None
    created_at: dt.datetime
    solve_count: int = 0
    files: list[FileOut] = []
    hints: list[HintOut] = []


class ChallengeIn(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    description: str = ""
    course: str = ""
    category_id: int
    difficulty: str = Field(default="easy", pattern="^(easy|medium|hard|insane)$")
    points: int | None = Field(default=None, ge=0, le=100000)
    flag: str = Field(min_length=1, max_length=255)
    flag_format: str = Field(default="PGH{...}", max_length=100)
    target_type: str = Field(default="file", pattern="^(file|url|simulator)$")
    target_url: str = Field(default="", max_length=500)
    author_name: str = Field(default="", max_length=80)
    status: str = Field(default="active", pattern="^(active|hidden)$")
    order_index: int = 1
    max_attempts: int | None = Field(default=None, ge=1, le=10000)
    slug: str | None = None


class ChallengeUpdate(BaseModel):
    target_type: str | None = Field(default=None, pattern="^(file|url|simulator)$")
    target_url: str | None = Field(default=None, max_length=500)
    title: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = None
    course: str | None = None
    category_id: int | None = None
    difficulty: str | None = Field(default=None, pattern="^(easy|medium|hard|insane)$")
    points: int | None = Field(default=None, ge=0, le=100000)
    flag: str | None = Field(default=None, min_length=1, max_length=255)
    flag_format: str | None = Field(default=None, max_length=100)
    author_name: str | None = Field(default=None, max_length=80)
    status: str | None = Field(default=None, pattern="^(active|hidden)$")
    order_index: int | None = None
    max_attempts: int | None = Field(default=None, ge=1, le=10000)
    slug: str | None = None


# ---------------------------------------------------------------------------
# Soumissions
# ---------------------------------------------------------------------------


class SubmitIn(BaseModel):
    flag: str = Field(min_length=1, max_length=255)


class SubmitResult(BaseModel):
    correct: bool
    message: str
    points_awarded: int = 0
    already_solved: bool = False
    first_blood: bool = False
    attempts_used: int = 0
    max_attempts: int | None = None


class SubmissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    challenge_id: int
    challenge_title: str
    challenge_slug: str
    user_id: int
    username: str
    submitted_flag: str
    correct: bool
    submitted_at: dt.datetime


# ---------------------------------------------------------------------------
# Classement et statistiques
# ---------------------------------------------------------------------------


class ScoreboardEntry(BaseModel):
    rank: int
    user_id: int
    username: str
    points: int
    solved_count: int
    last_solve_at: dt.datetime | None = None


class ScorePoint(BaseModel):
    t: dt.datetime
    score: int


class ScoreEvolutionSeries(BaseModel):
    """Série de la courbe de progression d'un joueur."""

    user_id: int
    username: str
    points: list[ScorePoint]


class ScoreboardOut(BaseModel):
    entries: list[ScoreboardEntry]
    total_players: int
    total_challenges: int
    total_solves: int


class PlayerStats(BaseModel):
    points: int
    rank: int | None
    solved_count: int
    total_challenges: int
    hints_unlocked: int
    hints_cost: int
    submissions_total: int
    submissions_correct: int
    solves: list["SolveOut"]


class SolveOut(BaseModel):
    challenge_id: int
    slug: str
    title: str
    category: str
    points: int
    solved_at: dt.datetime
    first_blood: bool


class AdminStats(BaseModel):
    users_total: int
    users_active: int
    admins_total: int
    challenges_total: int
    challenges_active: int
    categories_total: int
    solves_total: int
    submissions_total: int
    submissions_correct: int
    success_rate: float


# ---------------------------------------------------------------------------
# Paramètres, journal, notifications
# ---------------------------------------------------------------------------


class SettingsOut(BaseModel):
    """Paramètres exposés publiquement (la page d'accueil s'y adapte)."""

    challenges_open: bool
    registrations_open: bool
    scoreboard_public: bool
    countdown_target: dt.datetime | None = None
    site_title: str
    site_subtitle: str


class SettingsUpdate(BaseModel):
    challenges_open: bool | None = None
    registrations_open: bool | None = None
    scoreboard_public: bool | None = None
    countdown_target: dt.datetime | None = None
    site_title: str | None = Field(default=None, max_length=120)
    site_subtitle: str | None = Field(default=None, max_length=250)


class SuspectOut(BaseModel):
    actor: str
    attempts: int
    last_at: dt.datetime
    last_message: str


class LogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    level: str
    source: str
    message: str
    actor: str | None = None
    created_at: dt.datetime


class NotificationBroadcastIn(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    message: str = Field(default="", max_length=2000)
    link: str = Field(default="", max_length=255)


class BroadcastResult(BaseModel):
    recipients: int


class SentNotificationOut(BaseModel):
    created_at: dt.datetime
    kind: str
    title: str
    message: str
    link: str
    recipients: int


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    title: str
    message: str
    link: str
    read_at: dt.datetime | None = None
    created_at: dt.datetime


class MessageOut(BaseModel):
    message: str


PlayerStats.model_rebuild()


# ---------------------------------------------------------------------------
# Tickets (support joueur ↔ admin)
# ---------------------------------------------------------------------------


class AdminOption(BaseModel):
    """Administrateur proposé dans la liste déroulante d'ouverture de ticket."""

    id: int
    username: str


class TicketMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_id: int
    sender_username: str = ""
    from_admin: bool = False
    content: str
    created_at: dt.datetime
    has_image: bool = False
    image_name: str | None = None
    image_mime: str | None = None


class TicketOut(BaseModel):
    """Ticket vu par son propriétaire ou par l'administrateur assigné."""

    id: int
    challenge_id: int
    challenge_title: str = ""
    challenge_slug: str = ""
    player_id: int
    player_username: str = ""
    admin_id: int
    admin_username: str = ""
    # Pseudo d'auteur du défi, montré au joueur à la place du compte admin.
    organizer_display: str = ""
    status: str
    created_at: dt.datetime
    closed_at: dt.datetime | None = None
    unread: int = 0
    last_message_at: dt.datetime | None = None
    last_message_excerpt: str = ""


class TicketDetailOut(TicketOut):
    messages: list[TicketMessageOut] = []


class TicketCreate(BaseModel):
    challenge_id: int
    # Optionnel : si le défi a un organisateur attitré, le serveur l'impose et
    # ignore cette valeur. Le joueur ne la fournit que pour les défis sans
    # organisateur identifiable (repli sur le menu déroulant).
    admin_id: int | None = None
    content: str = Field(min_length=1, max_length=4000)


class TicketReply(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
