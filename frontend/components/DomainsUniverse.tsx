"use client";

/* « Carte de l'univers » des domaines : une carte du monde cyber en fond, les
   domaines posés dessus comme des marqueurs, tous reliés par des COURBES nettes
   et lumineuses au cœur central (le logo PIGHACK) — un vrai réseau neuronal, où
   des pulses de données remontent vers le cœur. Le plan s'incline en 3D au
   passage de la souris. Tout est coupé si « réduire les animations ». */

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Category } from "@/lib/types";
import { useTilt } from "@/lib/useTilt";
import { CategoryIcon } from "@/components/CategoryIcon";

/* Le cœur est au centre exact ; les domaines sont répartis tout autour, bien
   écartés, sur une ellipse large (rayons en %). */
const HUB = { x: 50, y: 50 };
const RX = 40, RY = 34;

/* Courbe quadratique cœur → nœud, bombée perpendiculairement pour un bel arc. */
function curve(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const off = Math.min(14, len * 0.28);
  const cx = mx + (-dy / len) * off;
  const cy = my + (dx / len) * off;
  return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
}

/* Fond : fines particules qui dérivent (profondeur), derrière le plan 3D. */
function DriftCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let w = 0, h = 0; const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    type P = { x: number; y: number; vx: number; vy: number; r: boolean };
    let pts: P[] = [];
    const resize = () => {
      const b = canvas.getBoundingClientRect(); w = b.width; h = b.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(54, Math.round((w * h) / 20000));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18, r: Math.random() < 0.25 }));
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    let raf = 0, vis = true;
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; }, { threshold: 0 }); io.observe(canvas);
    const step = () => {
      raf = requestAnimationFrame(step);
      if (!vis || document.hidden) return;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > w) p.vx *= -1; if (p.y < 0 || p.y > h) p.vy *= -1; }
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 110) { const al = (1 - d / 110) * 0.35; ctx.strokeStyle = (a.r || b.r) ? `rgba(239,68,68,${al * 0.5})` : `rgba(59,157,255,${al})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2); ctx.fillStyle = p.r ? "rgba(239,68,68,0.8)" : "rgba(120,190,255,0.8)"; ctx.fill(); }
    };
    step();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full opacity-70" />;
}

export function DomainsUniverse({ categories }: { categories: Category[] }) {
  const cats = categories.slice().sort((a, b) => a.order_index - b.order_index);
  const tilt = useTilt<HTMLDivElement>(7);
  const n = Math.max(cats.length, 1);
  // Répartition régulière autour du centre (premier nœud en haut).
  const spot = (i: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { x: HUB.x + Math.cos(a) * RX, y: HUB.y + Math.sin(a) * RY };
  };

  return (
    <section className="animate-fade-up">
      <h2 className="mb-1 text-center text-xl font-semibold">La carte des domaines</h2>
      <p className="mb-5 text-center text-sm text-zinc-500">Chaque domaine est un territoire, relié au cœur du réseau PIGHACK. Choisis ton point d&apos;entrée.</p>

      <div className="relative overflow-hidden rounded-2xl border border-zinc-800/80 bg-[#060910]/85 shadow-[0_24px_70px_-26px_rgba(0,0,0,0.95)]">
        {/* Particules de profondeur (plan fixe) */}
        <DriftCanvas />
        {/* Halos d'ambiance */}
        <div aria-hidden className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(55% 80% at 18% 28%, rgba(59,157,255,0.14), transparent 60%), radial-gradient(60% 85% at 85% 72%, rgba(239,68,68,0.13), transparent 55%)" }} />

        {/* ---- Plan 3D (desktop) : carte + réseau + nœuds ---- */}
        <div className="tilt3d relative hidden md:block" style={{ minHeight: "36rem" }}>
          <div
            ref={tilt.ref} onPointerMove={tilt.onPointerMove} onPointerLeave={tilt.onPointerLeave}
            className="tilt3d-bare absolute inset-0"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* Carte du monde : image grise colorisée en cyan par filtre (les
                océans restent transparents → le fond sombre fait l'océan). Plus
                fiable qu'un masque CSS, et les continents se détachent nettement. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/worldmap.webp" alt="" aria-hidden
              className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-[0.6]"
              style={{ filter: "grayscale(1) brightness(0.5) sepia(1) hue-rotate(168deg) saturate(6)" }} />
            {/* Grille cyber */}
            <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70"
              style={{ backgroundImage: "linear-gradient(rgba(59,157,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(59,157,255,0.06) 1px, transparent 1px)", backgroundSize: "46px 46px" }} />

            {/* ---- Réseau neuronal : courbes cœur ↔ domaines + pulses ---- */}
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <defs>
                <linearGradient id="uni-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#3b9dff" /><stop offset="100%" stopColor="#ff5a5a" />
                </linearGradient>
              </defs>
              {cats.map((c, i) => {
                const d = curve(HUB, spot(i));
                return (
                  <g key={c.id}>
                    {/* halo large */}
                    <path d={d} fill="none" stroke="url(#uni-grad)" strokeWidth={5} strokeOpacity={0.18} vectorEffect="non-scaling-stroke" />
                    {/* trait net continu */}
                    <path d={d} fill="none" stroke="url(#uni-grad)" strokeWidth={1.4} strokeOpacity={0.55} vectorEffect="non-scaling-stroke" />
                    {/* flux de données qui court le long */}
                    <path id={`uni-p${i}`} d={d} fill="none" stroke="#cfe6ff" strokeWidth={1.6} strokeOpacity={0.95} className="uni-link" vectorEffect="non-scaling-stroke" />
                    {/* pulse qui remonte vers le cœur */}
                    <circle r={0.7} fill="#cfe6ff">
                      <animateMotion dur={`${2.4 + (i % 4) * 0.5}s`} begin={`${i * 0.3}s`} repeatCount="indefinite" keyPoints="1;0" keyTimes="0;1" calcMode="linear">
                        <mpath href={`#uni-p${i}`} />
                      </animateMotion>
                    </circle>
                  </g>
                );
              })}
            </svg>

            {/* Cœur : logo PIGHACK — le médaillon est centré EXACTEMENT sur le
                point où convergent toutes les courbes (le label pend en dessous). */}
            <div className="absolute" style={{ left: `${HUB.x}%`, top: `${HUB.y}%`, transform: "translate(-50%,-50%) translateZ(40px)" }}>
              <div className="relative grid h-24 w-24 place-items-center rounded-full border border-brand/50 bg-black/60 shadow-[0_0_45px_-4px_rgba(59,157,255,0.6)] backdrop-blur-sm">
                <span className="absolute inset-0 animate-ping rounded-full border border-brand/30" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo-emblem.webp" alt="" width={56} height={56} className="h-14 w-14 object-contain" />
                <span className="absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap font-display text-xs font-semibold uppercase tracking-[0.3em] text-zinc-300">PIGHACK</span>
              </div>
            </div>

            {/* Nœuds domaines (posés sur la carte, en avant du plan) */}
            {cats.map((c, i) => (
              <Link
                key={c.id} href={`/defis/?cat=${encodeURIComponent(c.slug)}`} title={c.description}
                className="group absolute"
                style={{ left: `${spot(i).x}%`, top: `${spot(i).y}%`, transform: "translate(-50%,-50%) translateZ(55px)" }}
              >
                {/* Le médaillon est centré pile sur le point relié au cœur ; le
                    label pend en dessous sans décaler l'icône. */}
                <span className="ring-spin relative grid h-16 w-16 place-items-center rounded-2xl border bg-black/70 backdrop-blur-sm transition duration-200 group-hover:-translate-y-1 group-hover:scale-110"
                  style={{ borderColor: `${c.accent}40`, boxShadow: `0 0 26px -6px ${c.accent}`, ["--ring-c" as string]: c.accent }}>
                  <span className="absolute inset-0 rounded-2xl opacity-0 transition group-hover:opacity-100" style={{ boxShadow: `0 0 36px -2px ${c.accent}` }} />
                  <span className="relative z-[2]" style={{ color: c.accent }}><CategoryIcon slug={c.slug} className="h-8 w-8" /></span>
                  <span className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-2.5 py-0.5 text-sm font-medium text-zinc-100 backdrop-blur-sm transition group-hover:text-white">{c.name}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* ---- Grille (mobile) ---- */}
        <div className="relative grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 md:hidden">
          {cats.map((c) => (
            <Link key={c.id} href={`/defis/?cat=${encodeURIComponent(c.slug)}`} title={c.description}
              className="group flex flex-col items-center gap-2 rounded-xl border bg-black/50 p-4 backdrop-blur-sm transition active:scale-95"
              style={{ borderColor: `${c.accent}55` }}>
              <span className="ring-spin relative grid h-14 w-14 place-items-center rounded-xl bg-black/70" style={{ boxShadow: `0 0 22px -8px ${c.accent}`, color: c.accent, ["--ring-c" as string]: c.accent }}>
                <span className="relative z-[2]"><CategoryIcon slug={c.slug} className="h-8 w-8" /></span>
              </span>
              <span className="text-sm font-medium text-zinc-200">{c.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
