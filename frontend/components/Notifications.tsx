"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx, timeAgo } from "@/lib/format";
import type { AppNotification } from "@/lib/types";

/* Cloche de notifications + toasts, repris de beninctf :
   - badge de non-lues, panneau déroulant, marquage lu ;
   - toast sonore à l'arrivée d'une notification (premier sang, annonce). */

const KIND_PATHS: Record<string, ReactNode> = {
  firstblood: (<><path d="M12 3.2s5.3 6 5.3 9.7A5.3 5.3 0 0 1 12 18.2a5.3 5.3 0 0 1-5.3-5.3C6.7 9.2 12 3.2 12 3.2z" /><path d="M9.4 13.6a2.6 2.6 0 0 0 2.6 2.6" /></>),
  firstblood_watch: (<><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" /></>),
  announce: (<><path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1z" /><path d="M15 8a4 4 0 0 1 0 8M18 5a7 7 0 0 1 0 14" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>),
};
const KIND_COLOR: Record<string, string> = {
  firstblood: "text-red-500", firstblood_watch: "text-red-400",
  announce: "text-brand", info: "text-brand",
};

function KindIcon({ kind, className = "h-[18px] w-[18px]" }: { kind: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className={cx(KIND_COLOR[kind] ?? "text-zinc-400", className)}>
      {KIND_PATHS[kind] ?? KIND_PATHS.info}
    </svg>
  );
}

/* ------------------------------ Son (Web Audio) ----------------------- */
function useChime() {
  const ctxRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    const unlock = () => {
      if (ctxRef.current) return;
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) { try { ctxRef.current = new Ctor(); } catch { ctxRef.current = null; } }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);
  return useCallback((high: boolean) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume();
    const bip = (t: number, f: number, d: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + 0.02);
    };
    const t = ctx.currentTime;
    bip(t, high ? 880 : 660, 0.28);
    bip(t + 0.16, high ? 1320 : 880, 0.34);
  }, []);
}

export function NotificationsBell() {
  const { user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const ref = useRef<HTMLDivElement | null>(null);
  const seen = useRef<Set<number>>(new Set());
  const first = useRef(true);
  const chime = useChime();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const refresh = useCallback(async () => {
    try {
      const [list, count] = await Promise.all([api.notifications(15), api.unreadCount()]);
      setItems(list);
      setUnread(count.count);
      // Toasts : nouvelles notifications non lues depuis le dernier relevé.
      // Au tout premier chargement on n'affiche rien (pas de rejeu du passé).
      const fresh = list.filter((n) => n.read_at === null && !seen.current.has(n.id));
      list.forEach((n) => seen.current.add(n.id));
      if (!first.current && fresh.length) {
        setToasts((t) => [...fresh.slice(0, 3), ...t].slice(0, 4));
        chime(fresh.some((n) => n.kind.startsWith("firstblood")));
      }
      first.current = false;
    } catch { /* silencieux : un relevé raté ne casse pas la cloche */ }
  }, [chime]);

  useEffect(() => {
    if (!user) return;
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 15_000);
    return () => clearInterval(timer);
  }, [user, refresh]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  if (!user) return null;

  const openItem = (n: AppNotification) => {
    api.markNotificationRead(n.id).catch(() => {});
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    setUnread((u) => Math.max(0, u - (n.read_at === null ? 1 : 0)));
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const markAll = () => {
    api.markAllNotificationsRead().catch(() => {});
    setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
    setUnread(0);
  };

  const dismissToast = (id: number) => setToasts((t) => t.filter((n) => n.id !== id));

  return (
    <>
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen((o) => !o)}
          className={cx("relative grid h-9 w-9 place-items-center rounded-md transition hover:bg-zinc-900 hover:text-white", open ? "text-white" : "text-zinc-400")}
          aria-label="Notifications" aria-expanded={open}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
          </svg>
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-zinc-950">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </button>

        {open ? (
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/95 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
              <p className="text-sm font-semibold text-white">
                Notifications
                {unread > 0 ? <span className="ml-2 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-400">{unread} non lue{unread > 1 ? "s" : ""}</span> : null}
              </p>
              {unread > 0 ? <button onClick={markAll} className="text-xs text-brand transition hover:text-brand-hover">Tout marquer lu</button> : null}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-zinc-500">Aucune notification.</li>
              ) : items.map((n) => {
                const isUnread = n.read_at === null;
                return (
                  <li key={n.id}>
                    <button onClick={() => openItem(n)} className="flex w-full items-start gap-3 border-b border-zinc-900 px-4 py-3 text-left transition hover:bg-zinc-900/60">
                      <KindIcon kind={n.kind} className="mt-0.5 h-[18px] w-[18px]" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className={cx("truncate text-sm font-medium", isUnread ? "text-white" : "text-zinc-400")}>{n.title}</span>
                          {isUnread ? <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" /> : null}
                        </span>
                        {n.message ? <span className="mt-0.5 line-clamp-2 block text-xs text-zinc-500">{n.message}</span> : null}
                        <span className="mt-1 block text-[11px] text-zinc-600">{timeAgo(n.created_at)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Toasts — rendus via un portail sur <body> : en `fixed` à l'intérieur
          de l'en-tête (qui a un backdrop-blur), ils se positionnaient par
          rapport au header et se retrouvaient « collés » sous celui-ci. */}
      {mounted && toasts.length
        ? createPortal(
            <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
              {toasts.map((n) => (
                <div key={n.id} className="pointer-events-auto flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/95 p-3.5 shadow-2xl backdrop-blur">
                  <span className={cx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border", n.kind.startsWith("firstblood") ? "border-red-500/40 bg-red-500/10" : "border-brand/40 bg-brand/10")}>
                    <KindIcon kind={n.kind} className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">{n.title}</p>
                    {n.message ? <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{n.message}</p> : null}
                    {n.link ? <button onClick={() => { router.push(n.link); dismissToast(n.id); }} className="mt-1.5 text-xs font-medium text-brand hover:text-brand-hover">Voir →</button> : null}
                  </div>
                  <button onClick={() => dismissToast(n.id)} className="shrink-0 text-zinc-500 hover:text-white" aria-label="Fermer">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} className="h-4 w-4"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
