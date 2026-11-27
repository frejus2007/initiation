"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { useDocumentTitle } from "@/lib/hooks";
import type { Scoreboard, ScoreboardEntry, ScoreEvolutionSeries, Settings } from "@/lib/types";
import { ScoreCurveChart } from "@/components/ScoreCurveChart";

/* Scoreboard — même design et même disposition que l'ancien site (lui-même
   repris de beninctf) : en-tête « Scoreboard / Classement en direct », podium
   02 · 01 · 03, courbe de progression, puis tableau Rang | Joueur | Résolus | Score. */

const REFRESH_MS = 20_000;

const PLACES = [
  {
    number: "01", label: "Premier", medal: "#ef4444", glow: "0 0 34px rgba(239,68,68,0.75)",
    order: "sm:order-2", delay: "40ms", pad: "pt-14 pb-6",
    card: "border-red-500/60 bg-gradient-to-b from-red-500/[0.12] via-zinc-950/70 to-zinc-950/50 hover:shadow-[0_0_55px_-18px_rgba(239,68,68,0.95)]",
    accent: "from-red-500/0 via-red-400 to-red-500/0",
  },
  {
    number: "02", label: "Second", medal: "#e4e4e7", glow: "0 0 26px rgba(228,228,231,0.4)",
    order: "sm:order-1", delay: "160ms", pad: "pt-8 pb-5",
    card: "border-zinc-500/45 bg-gradient-to-b from-zinc-400/10 via-zinc-950/70 to-zinc-950/50 hover:shadow-[0_0_55px_-18px_rgba(228,228,231,0.5)]",
    accent: "from-zinc-500/0 via-zinc-300 to-zinc-500/0",
  },
  {
    number: "03", label: "Troisième", medal: "#f59e0b", glow: "0 0 26px rgba(245,158,11,0.55)",
    order: "sm:order-3", delay: "280ms", pad: "pt-8 pb-5",
    card: "border-amber-500/45 bg-gradient-to-b from-amber-500/10 via-zinc-950/70 to-zinc-950/50 hover:shadow-[0_0_55px_-18px_rgba(245,158,11,0.7)]",
    accent: "from-amber-500/0 via-amber-400 to-amber-500/0",
  },
] as const;

export default function ClassementPage() {
  useDocumentTitle("Scoreboard");
  const { user } = useAuth();
  const [board, setBoard] = useState<Scoreboard | null>(null);
  const [evolution, setEvolution] = useState<ScoreEvolutionSeries[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      // Classement et courbe récupérés ensemble pour rester cohérents.
      const [b, evo, st] = await Promise.all([
        api.scoreboard(),
        api.scoreEvolution(10).catch(() => [] as ScoreEvolutionSeries[]),
        api.settings().catch(() => null),
      ]);
      setBoard(b);
      setEvolution(evo);
      if (st) setSettings(st);
      setError(null);
      setUpdatedAt(Date.now());
    } catch (e) {
      // On garde le dernier état connu : une coupure ne vide pas le classement.
      setError(e instanceof Error ? e.message : "Erreur de chargement.");
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  const frozen = settings !== null && !settings.scoreboard_public && user?.role !== "admin";
  const entries = board?.entries ?? [];
  // Le podium ne montre que des joueurs ayant marqué : un « 01 » à 0 point n'a pas de sens.
  const podium = entries.filter((e) => e.points > 0).slice(0, 3);
  const isMe = (e: ScoreboardEntry) => !!user && e.user_id === user.id;

  return (
    <div className="space-y-8">
      <header className="animate-fade-up text-center">
        <h1 className="text-4xl font-bold tracking-tight">Scoreboard</h1>
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.35em] text-red-400">Classement en direct</p>
      </header>

      {error && !board ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm text-red-400">{error}</p>
      ) : null}

      {frozen ? (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-10 text-center">
          <h2 className="text-lg font-semibold text-amber-300">Classement gelé</h2>
          <p className="mt-2 text-sm text-amber-200/70">
            Les organisateurs ont masqué le classement. Les positions seront révélées plus tard.
          </p>
        </section>
      ) : (
        <>
          {/* ------------------------------ Podium ----------------------------- */}
          <section className="animate-fade-up" style={{ animationDelay: "100ms" }}>
            {!board ? (
              <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-center">
                {[0, 1, 2].map((i) => <div key={i} className="h-56 w-full rounded-2xl border border-zinc-800 bg-zinc-900/40 sm:max-w-xs" />)}
              </div>
            ) : podium.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
                Aucun flag capturé pour le moment : le premier à marquer prendra la tête.
              </p>
            ) : (
              <div className="relative">
                <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-8 bottom-0 bg-[radial-gradient(45%_70%_at_50%_55%,rgba(239,68,68,0.20),transparent_75%)]" />
                <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-center sm:gap-6 lg:gap-8">
                  {podium.map((entry, i) => <PodiumPlace key={entry.user_id} entry={entry} place={PLACES[i]} mine={isMe(entry)} />)}
                </div>
                <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-zinc-700 to-transparent" />
              </div>
            )}
          </section>

          {/* ---------------------------- Progression -------------------------- */}
          <section className="animate-fade-up overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 backdrop-blur-sm sm:p-6" style={{ animationDelay: "200ms" }}>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-baseline sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Progression des points</h2>
                <p className="mt-1 text-xs text-zinc-500">Évolution du score au fil des résolutions — 10 meilleurs joueurs</p>
              </div>
              {updatedAt ? (
                <p className="flex items-center gap-2 text-xs text-zinc-500">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping-dot absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
                  </span>
                  Mis à jour à {new Date(updatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </p>
              ) : null}
            </div>
            {evolution.length ? (
              <>
                <ScoreCurveChart data={evolution} height={360} />
                <p className="mt-2 text-center text-[11px] text-zinc-600">Survolez une courbe pour la mettre en avant · cliquez un nom dans la légende pour le masquer · icône en haut à droite pour télécharger</p>
              </>
            ) : (
              <div className="rounded-lg border border-zinc-800/50 bg-zinc-900/40 px-4 py-12 text-center text-sm text-zinc-500">
                {board ? "La courbe apparaîtra avec les premiers flags capturés." : "Chargement…"}
              </div>
            )}
          </section>

          {/* ------------------------------ Tableau ---------------------------- */}
          <section className="animate-fade-up" style={{ animationDelay: "300ms" }}>
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/60 to-zinc-950/60 backdrop-blur-sm">
              <div className="overflow-x-auto">
                <div className="max-h-[560px] overflow-y-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur-sm">
                      <tr className="border-b border-zinc-800/50">
                        <th className="w-16 px-3 py-4 text-xs sm:w-24 sm:px-5 font-semibold uppercase tracking-wider text-zinc-400">Rang</th>
                        <th className="px-3 py-4 text-xs font-semibold uppercase tracking-wider text-zinc-400 sm:px-5">Joueur</th>
                        <th className="px-3 py-4 text-right text-xs font-semibold uppercase tracking-wider text-zinc-400 sm:px-5"><span className="sm:hidden">Rés.</span><span className="hidden sm:inline">Résolus</span></th>
                        <th className="px-3 py-4 text-right text-xs font-semibold uppercase tracking-wider text-zinc-400 sm:px-5">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/30">
                      {entries.length === 0 ? (
                        <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-zinc-500">{board ? "Aucun joueur pour le moment." : "Chargement…"}</td></tr>
                      ) : entries.map((e) => {
                        const mine = isMe(e);
                        return (
                          <tr key={e.user_id} className={cx("transition", mine ? "border-l-2 border-l-red-500/50 bg-red-500/5 hover:bg-red-500/10" : "hover:bg-zinc-800/30")}>
                            <td className="px-3 py-4 sm:px-5"><span className="font-mono font-bold text-zinc-300">{String(e.rank).padStart(2, "0")}</span></td>
                            <td className="max-w-0 px-3 py-4 sm:px-5">
                              <p className={cx("truncate font-semibold", mine ? "text-red-400" : "text-zinc-100")}>{e.username}</p>
                              {mine ? <p className="text-xs text-red-400/70">Vous</p> : null}
                            </td>
                            <td className="px-3 py-4 text-right font-mono text-zinc-300 sm:px-5">{e.solved_count}</td>
                            <td className="px-3 py-4 text-right sm:px-5"><span className="font-mono text-base font-bold text-red-400 sm:text-lg">{e.points.toLocaleString("fr-FR")}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            {board ? (
              <p className="mt-4 text-xs text-zinc-500">
                {board.total_players} joueur(s) au classement · {board.total_challenges} challenge(s) · {board.total_solves} résolution(s)
              </p>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}

function PodiumPlace({ entry, place, mine }: { entry: ScoreboardEntry; place: (typeof PLACES)[number]; mine: boolean }) {
  return (
    <div className={`w-full animate-fade-up sm:w-auto sm:max-w-xs sm:flex-1 lg:max-w-sm ${place.order}`} style={{ animationDelay: place.delay }}>
      <article className={`relative flex h-full flex-col items-center rounded-2xl border px-6 text-center backdrop-blur-sm transition duration-300 hover:-translate-y-1.5 ${place.card} ${place.pad}`}>
        <div aria-hidden className={`absolute inset-x-5 top-0 h-px bg-gradient-to-r ${place.accent}`} />
        <span className="font-mono text-6xl font-bold leading-none tracking-tight sm:text-7xl" style={{ color: place.medal, textShadow: place.glow }}>
          {place.number}
        </span>
        <h3 className={`mt-5 w-full truncate text-base font-semibold ${mine ? "text-red-400" : "text-zinc-100"}`} title={entry.username}>
          {mine ? <span className="mr-1.5 text-red-400" title="Vous">⚑</span> : null}
          {entry.username}
          {place.number === "01" ? <span className="ml-1.5 text-red-400" title="En tête du classement">★</span> : null}
        </h3>
        <p className="mt-1 font-mono text-lg font-bold text-red-400">
          {entry.points.toLocaleString("fr-FR")} <span className="text-sm font-semibold text-zinc-500">pts</span>
        </p>
        <div className="mt-auto w-full pt-6">
          <div aria-hidden className="h-px w-full bg-zinc-800/80" />
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.35em] text-zinc-500">{place.label}</p>
        </div>
      </article>
    </div>
  );
}
