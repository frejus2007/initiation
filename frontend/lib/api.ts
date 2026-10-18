/* ==========================================================================
   Client API PIGHACK.
   La session vit dans localStorage (jeton JWT + profil), avec les MÊMES clés
   que l'ancien site : les joueurs déjà connectés le restent après la refonte.
   Le jeton fait autorité ; le profil stocké ne sert qu'à l'affichage et
   n'est jamais utilisé pour décider d'une autorisation.
   ========================================================================== */
import type {
  AdminStats, Category, CategoryInput, ChallengeAdmin, ChallengeDetail,
  ChallengeFile, ChallengeInput, ChallengeListItem, Hint, HintInput, LogEntry,
  Message, PlayerStats, Role, Scoreboard, ScoreEvolutionSeries, Settings, SubmitResult, Submission,
  TokenOut, User, UserStatus,
} from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api";

const TOKEN_KEY = "pighack_token";
const USER_KEY = "pighack_user";
export const SESSION_EVENT = "pighack:session";

/* ------------------------------- Session ------------------------------ */

export function getToken(): string | null {
  try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function getStoredUser(): User | null {
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch { return null; }
}

export function setSession(token: string, user: User | null): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch { /* mode privé : la session ne survivra pas */ }
  notify();
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch { /* rien à faire */ }
  notify();
}

function notify() {
  try { window.dispatchEvent(new Event(SESSION_EVENT)); } catch { /* SSR */ }
}

/* ---------------------------- Requêtage ------------------------------- */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface RequestOptions {
  /** N'envoie pas le jeton et ne touche pas à la session en cas d'erreur. */
  anonymous?: boolean;
}

/** Extrait un message lisible des erreurs FastAPI / Pydantic. */
function extractMessage(payload: unknown): string | null {
  if (!payload) return null;
  if (typeof payload === "string") return payload;
  const p = payload as { detail?: unknown; message?: unknown };
  const detail = p.detail !== undefined ? p.detail : p.message;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === "string" ? d : (d && (d as { msg?: string }).msg) || ""))
      .filter(Boolean)
      .join(" — ");
  }
  return null;
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const hasBody = body !== undefined && body !== null && method !== "GET";
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (hasBody && !isForm) headers["Content-Type"] = "application/json";

  if (!opts.anonymous) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      cache: "no-store",
      body: hasBody ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError("Impossible de joindre le serveur.", 0);
  }

  if (response.status === 204) return null as T;

  const isJson = (response.headers.get("content-type") || "").includes("application/json");
  const payload: unknown = isJson ? await response.json() : { detail: await response.text() };

  if (!response.ok) {
    const message = extractMessage(payload) || `Erreur ${response.status}`;
    if (!opts.anonymous) {
      if (response.status === 403 && /banni/i.test(message)) {
        // Compte banni : on purge la session et on montre la page dédiée.
        clearSession();
        if (!window.location.pathname.startsWith("/acces-refuse")) {
          window.location.replace("/acces-refuse/");
        }
      } else if (response.status === 401) {
        // Jeton expiré ou invalide : simple déconnexion, sans page d'erreur.
        clearSession();
      }
    }
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

/** Télécharge un fichier protégé (en-tête Authorization requis). */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(API_BASE + path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Impossible de joindre le serveur.", 0);
  }
  if (!response.ok) {
    let message = `Erreur ${response.status}`;
    try { message = extractMessage(await response.json()) || message; } catch { /* corps non JSON */ }
    if (response.status === 401) clearSession();
    throw new ApiError(message, response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const enc = encodeURIComponent;

/* ------------------------------ Endpoints ----------------------------- */

export const api = {
  /* Authentification */
  login: (identifier: string, password: string) =>
    request<TokenOut>("POST", "/auth/login", { identifier, password }, { anonymous: true }),
  register: (username: string, email: string, password: string) =>
    request<TokenOut>("POST", "/auth/register", { username, email, password }, { anonymous: true }),
  me: () => request<User>("GET", "/auth/me"),
  changePassword: (current_password: string, new_password: string) =>
    request<Message>("PUT", "/auth/me/password", { current_password, new_password }),

  /* Défis */
  challenges: () => request<ChallengeListItem[]>("GET", "/challenges"),
  categories: () => request<Category[]>("GET", "/challenges/categories", null, { anonymous: true }),
  challenge: (slug: string) => request<ChallengeDetail>("GET", `/challenges/${enc(slug)}`),
  submitFlag: (slug: string, flag: string) =>
    request<SubmitResult>("POST", `/challenges/${enc(slug)}/submit`, { flag }),
  revealHint: (slug: string, hintId: number) =>
    request<Hint>("POST", `/challenges/${enc(slug)}/hints/${hintId}/reveal`, {}),
  downloadChallengeFile: (slug: string, file: ChallengeFile) =>
    downloadFile(`/challenges/${enc(slug)}/files/${file.id}`, file.original_name),

  /* Joueur */
  myStats: () => request<PlayerStats>("GET", "/users/me/stats"),
  scoreboard: () => request<Scoreboard>("GET", "/users/scoreboard", null, { anonymous: true }),
  scoreEvolution: (limit = 10) =>
    request<ScoreEvolutionSeries[]>("GET", `/users/scoreboard/evolution?limit=${limit}`, null, { anonymous: true }),
  settings: () => request<Settings>("GET", "/settings", null, { anonymous: true }),

  /* Administration */
  admin: {
    stats: () => request<AdminStats>("GET", "/admin/stats"),
    updateSettings: (patch: Partial<Settings>) => request<Settings>("PUT", "/settings", patch),

    categories: () => request<Category[]>("GET", "/admin/categories"),
    createCategory: (payload: CategoryInput) => request<Category>("POST", "/admin/categories", payload),

    challenges: () => request<ChallengeAdmin[]>("GET", "/admin/challenges"),
    createChallenge: (payload: ChallengeInput) =>
      request<ChallengeAdmin>("POST", "/admin/challenges", payload),
    updateChallenge: (id: number, payload: Partial<ChallengeInput>) =>
      request<ChallengeAdmin>("PUT", `/admin/challenges/${id}`, payload),
    deleteChallenge: (id: number) => request<Message>("DELETE", `/admin/challenges/${id}`),
    addHint: (id: number, hint: HintInput) =>
      request<Message>("POST", `/admin/challenges/${id}/hints`, hint),
    clearHints: (id: number) => request<Message>("DELETE", `/admin/challenges/${id}/hints`),
    uploadFile: (id: number, file: File) => {
      const fd = new FormData();
      fd.append("file", file, file.name);
      return request<ChallengeFile>("POST", `/admin/challenges/${id}/files`, fd);
    },
    deleteFile: (id: number, fileId: number) =>
      request<Message>("DELETE", `/admin/challenges/${id}/files/${fileId}`),

    users: () => request<User[]>("GET", "/admin/users"),
    setRole: (id: number, role: Role) => request<User>("PUT", `/admin/users/${id}/role`, { role }),
    setStatus: (id: number, status: UserStatus) =>
      request<User>("PUT", `/admin/users/${id}/status`, { status }),
    resetPassword: (id: number, new_password: string) =>
      request<Message>("POST", `/auth/${id}/password`, { new_password }),

    submissions: (limit = 300) => request<Submission[]>("GET", `/admin/submissions?limit=${limit}`),
    logs: (limit = 300) => request<LogEntry[]>("GET", `/admin/logs?limit=${limit}`),
  },
};
