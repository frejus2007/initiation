/* ==========================================================================
   Client API PIGHACK.
   La session vit dans localStorage (jeton JWT + profil), avec les MÊMES clés
   que l'ancien site : les joueurs déjà connectés le restent après la refonte.
   Le jeton fait autorité ; le profil stocké ne sert qu'à l'affichage et
   n'est jamais utilisé pour décider d'une autorisation.
   ========================================================================== */
import { solvePow } from "./pow";
import type {
  AdminOption, AdminStats, Ticket, TicketDetail, TicketFilter, TicketMessage, Category, CategoryInput, ChallengeAdmin, ChallengeDetail,
  ChallengeFile, ChallengeInput, ChallengeListItem, Hint, HintInput, LogEntry,
  AppNotification, Message, PlayerStats, Role, Scoreboard, ScoreEvolutionSeries, SentNotification, Settings, Suspect, SubmitResult, Submission,
  TokenOut, User, UserStatus, Mission,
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
  /** En-têtes supplémentaires (ex. preuve de travail). */
  headers?: Record<string, string>;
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
  if (typeof detail === "object" && detail !== null) {
    const d = detail as { message?: unknown };
    if (typeof d.message === "string") return d.message;
  }
  return null;
}

/**
 * Signale un navigateur piloté par un agent (webdriver) ou un outil headless.
 * Sert d'indice anti-triche : le backend refuse connexion et soumission quand
 * ce drapeau est présent. Imparfait (un agent peut le retirer), mais il attrape
 * les automatisations naïves — Selenium, Puppeteer, Playwright, Chromium headless.
 */
let _autoFlag: string | null = null;
function automationFlag(): string | null {
  if (_autoFlag !== null) return _autoFlag || null;
  _autoFlag = "";
  try {
    const w = window as unknown as Record<string, unknown>;
    const nav = navigator as Navigator & { webdriver?: boolean };
    const hit =
      nav.webdriver === true ||
      !!w.__playwright || !!w.__puppeteer || !!w._phantom || !!w.callPhantom || !!w.__nightmare ||
      /headlesschrome|phantomjs|slimerjs|nightmare/i.test(navigator.userAgent) ||
      Object.keys(document).some((k) => k.startsWith("$cdc_") || k.startsWith("$chrome_asyncScriptInfo"));
    _autoFlag = hit ? "1" : "";
  } catch { _autoFlag = ""; }
  return _autoFlag || null;
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const auto = automationFlag();
  if (auto) headers["X-PH-Auto"] = auto;
  if (opts.headers) Object.assign(headers, opts.headers);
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
  submitFlag: async (slug: string, flag: string) => {
    // Preuve de travail exigée par le serveur avant toute soumission.
    const pow = await request<{ challenge: string; bits: number }>("GET", `/challenges/pow`);
    const nonce = solvePow(pow.challenge, pow.bits);
    return request<SubmitResult>("POST", `/challenges/${enc(slug)}/submit`, { flag }, {
      headers: { "X-Pow": pow.challenge, "X-Pow-Nonce": nonce },
    });
  },
  revealHint: async (slug: string, hintId: number) => {
    // Même anti-automatisation que la soumission de flag : on résout une preuve
    // de travail fraîche (à usage unique) avant d'acheter l'indice.
    const pow = await request<{ challenge: string; bits: number }>("GET", `/challenges/pow`);
    const nonce = solvePow(pow.challenge, pow.bits);
    return request<Hint>("POST", `/challenges/${enc(slug)}/hints/${hintId}/reveal`, {}, {
      headers: { "X-Pow": pow.challenge, "X-Pow-Nonce": nonce },
    });
  },
  downloadChallengeFile: (slug: string, file: ChallengeFile) =>
    downloadFile(`/challenges/${enc(slug)}/files/${file.id}`, file.original_name),
  missions: () => request<Mission[]>("GET", "/missions"),
  mission: (slug: string) => request<Mission>("GET", `/missions/${enc(slug)}`),
  submitMissionFlag: (slug: string, flag: string) => request<SubmitResult>("POST", `/missions/${enc(slug)}/submit`, { flag }),

  /* Joueur */
  myStats: () => request<PlayerStats>("GET", "/users/me/stats"),
  scoreboard: () => request<Scoreboard>("GET", "/users/scoreboard", null, { anonymous: true }),
  scoreEvolution: (limit = 10) =>
    request<ScoreEvolutionSeries[]>("GET", `/users/scoreboard/evolution?limit=${limit}`, null, { anonymous: true }),
  settings: () => request<Settings>("GET", "/settings", null, { anonymous: true }),

  /* Notifications (joueur) */
  notifications: (limit = 15) => request<AppNotification[]>("GET", `/notifications?limit=${limit}`),
  unreadCount: () => request<{ count: number }>("GET", "/notifications/unread-count"),
  markNotificationRead: (id: number) => request<AppNotification>("POST", `/notifications/${id}/read`, {}),
  markAllNotificationsRead: () => request<Message>("POST", "/notifications/read-all", {}),

  /* Tickets (joueur) */
  ticketAdmins: () => request<AdminOption[]>("GET", "/tickets/admins"),
  myTickets: () => request<Ticket[]>("GET", "/tickets/mine"),
  openTicket: (challenge_id: number, admin_id: number | null, content: string) =>
    request<TicketDetail>("POST", "/tickets", { challenge_id, admin_id, content }),
  ticket: (id: number) => request<TicketDetail>("GET", `/tickets/${id}`),
  replyTicket: (id: number, content: string) =>
    request<TicketMessage>("POST", `/tickets/${id}/messages`, { content }),
  attachTicketImage: (id: number, file: File, caption = "") => {
    const fd = new FormData();
    fd.append("file", file, file.name);
    if (caption) fd.append("caption", caption);
    return request<TicketMessage>("POST", `/tickets/${id}/attachments`, fd);
  },
  // L'image est privée : on la récupère avec l'en-tête Authorization puis on
  // en fait une URL d'objet locale (impossible via un simple <img src>).
  ticketImageUrl: async (ticketId: number, messageId: number): Promise<string> => {
    const token = getToken();
    const r = await fetch(`${API_BASE}/tickets/${ticketId}/attachments/${messageId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!r.ok) {
      if (r.status === 401) clearSession();
      throw new ApiError("Image indisponible", r.status);
    }
    return URL.createObjectURL(await r.blob());
  },

  /* Administration */
  admin: {
    stats: () => request<AdminStats>("GET", "/admin/stats"),
    updateSettings: (patch: Partial<Settings>) => request<Settings>("PUT", "/settings", patch),

    categories: () => request<Category[]>("GET", "/admin/categories"),
    createCategory: (payload: CategoryInput) => request<Category>("POST", "/admin/categories", payload),

    challenges: () => request<ChallengeAdmin[]>("GET", "/admin/challenges"),
    missions: () => request<any[]>("GET", "/admin/missions"),
    createMission: (payload: any) => request<any>("POST", "/admin/missions", payload),
    attachMissionChallenge: (missionId: number, payload: { challenge_id: number; order_index: number; required: boolean }) => request<any>("POST", `/admin/missions/${missionId}/challenges`, payload),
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
    adjustPoints: (id: number, delta: number, reason = "") =>
      request<User>("POST", `/admin/users/${id}/points`, { delta, reason }),
    setUsername: (id: number, username: string) =>
      request<User>("PUT", `/admin/users/${id}/username`, { username }),
    resetPassword: (id: number, new_password: string) =>
      request<Message>("POST", `/auth/${id}/password`, { new_password }),

    submissions: (limit = 300) => request<Submission[]>("GET", `/admin/submissions?limit=${limit}`),
    sendNotification: (payload: { title: string; message: string; link: string }) =>
      request<{ recipients: number }>("POST", "/admin/notifications", payload),
    sentNotifications: (limit = 30) => request<SentNotification[]>("GET", `/admin/notifications?limit=${limit}`),
    antibotSuspects: () => request<Suspect[]>("GET", "/admin/antibot"),
    logs: (limit = 300) => request<LogEntry[]>("GET", `/admin/logs?limit=${limit}`),

    /* Tickets (admin assigné uniquement) */
    tickets: (filter: TicketFilter = "all") =>
      request<Ticket[]>("GET", `/tickets/admin/list?filter=${filter}`),
    closeTicket: (id: number) => request<Ticket>("POST", `/tickets/${id}/close`, {}),
  },
};
