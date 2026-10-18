"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api, ApiError, clearSession, getStoredUser, getToken, SESSION_EVENT, setSession,
} from "./api";
import type { User } from "./types";

interface AuthState {
  /** Profil courant (null = déconnecté). */
  user: User | null;
  /** false tant que la session locale n'a pas été lue (évite un flash). */
  ready: boolean;
  login: (identifier: string, password: string) => Promise<User>;
  register: (username: string, email: string, password: string) => Promise<User>;
  logout: () => void;
  /** Relit le profil depuis le serveur (points, rôle…). */
  refresh: () => Promise<User | null>;
  /** Ajuste les points affichés après une résolution ou un indice. */
  adjustPoints: (delta: number) => void;
}

const AuthContext = createContext<AuthState | null>(null);

/** Jeton obtenu → session provisoire → profil réel via /auth/me. */
async function openSession(token: string): Promise<User> {
  setSession(token, null);
  try {
    const profile = await api.me();
    setSession(token, profile);
    return profile;
  } catch (err) {
    clearSession();
    throw err;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setUser(getToken() ? getStoredUser() : null);
    sync();
    setReady(true);
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync); // autres onglets
    return () => {
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) return null;
    try {
      const profile = await api.me();
      setSession(token, profile);
      return profile;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) clearSession();
      return null;
    }
  }, []);

  const value = useMemo<AuthState>(() => ({
    user,
    ready,
    login: async (identifier, password) => openSession((await api.login(identifier, password)).access_token),
    register: async (username, email, password) =>
      openSession((await api.register(username, email, password)).access_token),
    logout: () => clearSession(),
    refresh,
    adjustPoints: (delta) => {
      const token = getToken();
      const current = getStoredUser();
      if (token && current) setSession(token, { ...current, points: Math.max(0, current.points + delta) });
    },
  }), [user, ready, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé sous <AuthProvider>.");
  return ctx;
}

/** Chemin courant à mémoriser pour revenir après la connexion. */
export function currentPath(): string {
  return window.location.pathname + window.location.search;
}

export function loginHref(next?: string): string {
  return next ? `/connexion/?suite=${encodeURIComponent(next)}` : "/connexion/";
}

/**
 * Garde de page : vérifie la session CÔTÉ SERVEUR (/auth/me) — le profil
 * local peut être périmé ou falsifié. Redirige vers la connexion sinon.
 * Renvoie le profil vérifié, ou null tant que la vérification est en cours.
 */
export function useRequireAuth(options: { admin?: boolean } = {}): User | null {
  const router = useRouter();
  const [verified, setVerified] = useState<User | null>(null);
  const admin = !!options.admin;

  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      router.replace(loginHref(currentPath()));
      return;
    }
    api.me().then((profile) => {
      if (cancelled) return;
      setSession(getToken() as string, profile);
      if (admin && profile.role !== "admin") {
        router.replace("/");
        return;
      }
      setVerified(profile);
    }).catch((err) => {
      if (cancelled) return;
      // 403 (banni) : la redirection vers /acces-refuse/ est déjà partie.
      if (err instanceof ApiError && err.status === 403) return;
      clearSession();
      router.replace(loginHref(currentPath()));
    });
    return () => { cancelled = true; };
  }, [admin, router]);

  return verified;
}
