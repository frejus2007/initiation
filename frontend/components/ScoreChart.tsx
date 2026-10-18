"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ScoreEvolutionSeries } from "@/lib/types";

/**
 * Courbe de progression des points (lignes en escalier), dans l'esprit du
 * ScoreCurveChart de beninctf — en SVG, sans bibliothèque. Aucun point n'est
 * inventé : chaque marche correspond à un flag ou un indice réel (API).
 * Survoler la légende isole un joueur ; cliquer le masque ou l'affiche.
 */

/* Dix teintes nettement distinctes, attribuées dans l'ordre du classement :
   deux joueurs affichés ne partagent jamais la même couleur. */
const PALETTE = ["#ef4444", "#3b9dff", "#fbbf24", "#34d399", "#a78bfa", "#fb923c", "#f472b6", "#22d3ee", "#a3e635", "#e4e4e7"];

const PAD = { l: 44, r: 14, t: 16, b: 36 };

function niceMax(v: number): number {
  if (v <= 100) return 100;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
}

export function ScoreChart({ data, height = 360 }: { data: ScoreEvolutionSeries[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  // Le tracé épouse la largeur réelle du conteneur : sur téléphone, le texte
  // reste lisible au lieu d'être réduit (ou de défiler horizontalement).
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 500 ? Math.round(height * 0.7) : height;

  const model = useMemo(() => {
    const now = Date.now();
    const series = data.map((s, i) => ({
      ...s,
      color: PALETTE[i % PALETTE.length],
      pts: s.points.map((p) => ({ t: new Date(p.t).getTime(), v: p.score })),
    }));
    // L'axe commence au premier flag (et non à l'inscription), pour que la
    // course soit lisible même si les comptes ont été créés bien avant.
    const events = series.flatMap((s) => s.pts.slice(1).map((p) => p.t));
    const first = events.length ? Math.min(...events) : now - 3_600_000;
    const t0 = first - Math.max(60_000, (now - first) * 0.04);
    const t1 = now;
    const maxV = niceMax(Math.max(100, ...series.flatMap((s) => s.pts.map((p) => p.v))));
    return { series, t0, t1, maxV };
  }, [data]);

  const { series, t0, t1, maxV } = model;
  const x = (t: number) => PAD.l + ((Math.max(t, t0) - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / maxV) * (H - PAD.t - PAD.b);

  const spanDays = (t1 - t0) / 86_400_000;
  const fmt = new Intl.DateTimeFormat("fr-FR", spanDays > 1.5 ? { day: "2-digit", month: "short" } : { hour: "2-digit", minute: "2-digit" });
  const nTicks = W < 500 ? 3 : 5;
  const ticks = Array.from({ length: nTicks }, (_, i) => t0 + ((t1 - t0) * i) / (nTicks - 1));

  const path = (pts: { t: number; v: number }[]) => {
    let d = `M ${x(pts[0].t)} ${y(pts[0].v)}`;
    for (let i = 1; i < pts.length; i++) d += ` H ${x(pts[i].t)} V ${y(pts[i].v)}`;
    return `${d} H ${x(t1)}`; // le niveau actuel se prolonge jusqu'à maintenant
  };

  const toggle = (id: number) => setHidden((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <div>
      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Progression des points des meilleurs joueurs">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = Math.round(maxV * f);
            return (
              <g key={f}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#27272a" strokeWidth={1} />
                <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fill="#71717a" fontSize={11} fontFamily="var(--font-mono)">{v}</text>
              </g>
            );
          })}
          {ticks.map((t, i) => (
            <text key={i} x={x(t)} y={H - 12} textAnchor={i === 0 ? "start" : i === nTicks - 1 ? "end" : "middle"} fill="#71717a" fontSize={11} fontFamily="var(--font-mono)">
              {fmt.format(t)}
            </text>
          ))}
          {series.map((s) => {
            if (hidden.has(s.user_id)) return null;
            const dim = hover !== null && hover !== s.user_id;
            const last = s.pts[s.pts.length - 1];
            return (
              <g key={s.user_id} opacity={dim ? 0.15 : 1}>
                <path d={path(s.pts)} fill="none" stroke={s.color} strokeWidth={hover === s.user_id ? 3 : 2} strokeLinejoin="round" />
                {s.pts.slice(1).map((p, i) => (
                  <circle key={i} cx={x(p.t)} cy={y(p.v)} r={3} fill={s.color}>
                    <title>{`${s.username} — ${p.v} pts · ${new Date(p.t).toLocaleString("fr-FR")}`}</title>
                  </circle>
                ))}
                <circle cx={x(t1)} cy={y(last.v)} r={4.5} fill={s.color} stroke="#000" strokeWidth={1.5}>
                  <title>{`${s.username} — ${last.v} pts`}</title>
                </circle>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {series.map((s) => (
          <button
            key={s.user_id}
            type="button"
            onMouseEnter={() => setHover(s.user_id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(s.user_id)}
            onBlur={() => setHover(null)}
            onClick={() => toggle(s.user_id)}
            aria-pressed={!hidden.has(s.user_id)}
            className={`inline-flex items-center gap-1.5 text-xs transition ${hidden.has(s.user_id) ? "text-zinc-600 line-through" : "text-zinc-400 hover:text-zinc-100"}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: hidden.has(s.user_id) ? "#3f3f46" : s.color }} />
            {s.username} <span className="font-mono text-zinc-500">({s.pts[s.pts.length - 1].v})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
