"use client";

import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Compte à rebours JJ:HH:MM:SS jusqu'à `target` (réglage countdown_target
 * défini par l'admin). Rien n'est affiché si aucune date n'est fixée.
 */
export function Countdown({ target, label = "Fin de la course dans" }: { target: string | null | undefined; label?: string }) {
  const end = target ? new Date(target).getTime() : NaN;
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (Number.isNaN(end)) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [end]);

  if (Number.isNaN(end) || now === null) return null;
  const left = Math.max(0, Math.floor((end - now) / 1000));
  const parts = [
    { v: Math.floor(left / 86400), l: "Jours" },
    { v: Math.floor((left % 86400) / 3600), l: "Heures" },
    { v: Math.floor((left % 3600) / 60), l: "Minutes" },
    { v: left % 60, l: "Secondes" },
  ];

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-5 backdrop-blur-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-red-400">
        {left === 0 ? "Course terminée" : label}
      </p>
      <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-4">
        {parts.map((p) => (
          <div key={p.l} className="rounded-lg border border-zinc-800 bg-black/50 px-2 py-3">
            <div className="font-mono text-3xl font-bold tabular-nums text-zinc-100 sm:text-4xl">{pad(p.v)}</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-zinc-500">{p.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
