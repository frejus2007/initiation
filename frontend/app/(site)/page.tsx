"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useTilt } from "@/lib/useTilt";
import { Countdown } from "@/components/Countdown";
import { DomainsUniverse } from "@/components/DomainsUniverse";
import { useHudReveal } from "@/lib/useHudReveal";

/* Page d'accueil, construite sur le modèle de beninctf : héros centré avec le
   logo flottant, présentation de la course, trois piliers, les domaines,
   puis un appel à l'action final. */

const MISSIONS = [
  {
    num: "01",
    title: "Explore les pistes",
    text: "Analyse des challenges de plusieurs catégories : Web, crypto, forensic, reverse, Linux, réseau, OSINT, PWN. Chaque défi ouvre ses propres pistes à analyser — fichiers, services, échanges — pour en extraire des preuves.",
  },
  {
    num: "02",
    title: "Capture le flag",
    text: <>Chaque défi cache un flag au format <span className="font-mono font-bold text-zinc-200">PGH{"{...}"}</span>. La validation est immédiate, les points sont fixés et ne baissent jamais, et le <span className="text-red-400">premier sang</span> revient au premier joueur qui résout un défi.</>,
  },
  {
    num: "03",
    title: "Grimpe au classement",
    text: <>Les défis sont rangés par catégorie et par palier de points, de <span className="text-brand underline decoration-brand/40 underline-offset-2">100</span> à <span className="text-red-400 underline decoration-red-400/40 underline-offset-2">500</span> points. Plus le palier est haut, plus le défi est corsé — et plus il rapporte. Le classement suit ta progression en direct : un repère pour avancer, se comparer et viser le sommet.</>,
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const categories = useAsync(() => api.categories());
  const board = useAsync(() => api.scoreboard());
  const settings = useAsync(() => api.settings());
  const ctaHref = user ? "/defis/" : "/inscription/";
  const logoTilt = useTilt<HTMLImageElement>(14);
  const hudRef = useHudReveal<HTMLElement>();

  return (
    <div className="space-y-16">
      {/* ------------------------------ Héros ----------------------------- */}
      <section className="animate-fade-up pt-6 text-center">
        <div className="tilt3d mx-auto mb-6 flex justify-center">
          <div className="animate-float drop-shadow-[0_0_40px_rgba(59,157,255,0.3)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={logoTilt.ref}
              onPointerMove={logoTilt.onPointerMove}
              onPointerLeave={logoTilt.onPointerLeave}
              src="/logo.webp" alt="PIGHACK — le phénix" width={480} height={716}
              className="tilt3d-bare h-auto w-44 cursor-grab sm:w-52"
            />
          </div>
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          <span className="text-gradient">PIGHACK</span> — <span className="text-zinc-200">La course CTF de Pigier</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl animate-fade-up text-lg text-zinc-400" style={{ animationDelay: "150ms" }}>
          « Le bon flag est le seul qui compte. »
        </p>
        <p className="mx-auto mt-3 max-w-2xl animate-fade-up text-sm text-zinc-500" style={{ animationDelay: "200ms" }}>
          Des défis de cybersécurité concrets, classés par catégorie et par difficulté.
          Analyse, exploite, déchiffre : ce sont <span className="text-zinc-300">les étudiants de Pigier Bénin</span>{" "}
          qui progressent ensemble, défi après défi, vers le sommet du classement.
        </p>
        <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-3" style={{ animationDelay: "300ms" }}>
          <Link
            href={ctaHref}
            className="rounded-lg bg-accent px-6 py-3 font-semibold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover hover:shadow-[0_10px_30px_-10px_rgba(239,68,68,0.7)]"
          >
            {user ? "Accéder aux challenges" : "Rejoindre la course"}
          </Link>
          <Link
            href="#course"
            className="rounded-lg border border-zinc-700 px-6 py-3 font-semibold text-zinc-200 transition hover:-translate-y-0.5 hover:border-brand/50 hover:text-brand-hover"
          >
            Le dossier de mission
          </Link>
        </div>

        {settings.data?.countdown_target ? (
          <div className="mx-auto mt-10 max-w-3xl animate-fade-up" style={{ animationDelay: "400ms" }}>
            <Countdown target={settings.data.countdown_target} />
          </div>
        ) : null}

      </section>

      {/* ----------------------- Dossier de mission ----------------------- */}
      <section
        id="course"
        ref={hudRef}
        className="ph-hud scroll-mt-24 overflow-hidden p-0 -mx-4 sm:-mx-8 lg:-mx-16 xl:-mx-24"
      >
        <div className="ph-hud-bg"><div className="ph-glow ph-glow-blue" /><div className="ph-glow ph-glow-red" /></div>
        <div className="ph-hud-sweep" />
        <span className="ph-corner tl" /><span className="ph-corner br" />

        <div className="relative z-[1] grid gap-0 lg:grid-cols-[1fr_380px]">
          {/* --- Colonne gauche : briefing --- */}
          <div className="border-b border-zinc-800/60 p-6 sm:p-8 lg:border-b-0 lg:border-r">
            {/* Surtitre */}
            <div className="mb-5 flex items-center gap-3">
              <span className="h-px w-8 bg-red-500" />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-red-400">
                Le terrain de jeu / 01
              </span>
            </div>

            {/* Headline */}
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-zinc-100 sm:text-4xl">
              Une course. Des preuves.<br />
              <span className="text-gradient">Un classement.</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
              Un CTF en solo, pensé comme une enquête technique. Explore, analyse, exploite et capture
              des flags pour marquer des points et gravir le classement.
            </p>

            {/* Dossier header */}
            <div className="mt-8 flex items-center justify-between border-b border-zinc-700/50 pb-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                Dossier de mission
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-600">
                CTF_PGH / Solo mode ┐
              </span>
            </div>

            {/* Missions numérotées */}
            <div className="mt-1 divide-y divide-zinc-800/50">
              {MISSIONS.map((m) => (
                <div key={m.num} className="py-5">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-2xl font-black text-red-500 sm:text-3xl">{m.num}</span>
                    <span className="font-mono text-xs text-zinc-600">/</span>
                    <h3 className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">{m.title}</h3>
                  </div>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400 sm:pl-12">{m.text}</p>
                </div>
              ))}
            </div>

            {/* Annotation code */}
            <div className="mt-4 font-mono text-[10px] leading-relaxed text-zinc-700">
              <span className="text-zinc-600">CATEGORIES :</span><br />
              {categories.data?.map((c) => (
                <span key={c.slug}>// {c.name.toUpperCase()}<br /></span>
              ))}
            </div>
          </div>

          {/* --- Colonne droite : stats + CTA --- */}
          <div className="flex flex-col justify-between p-6 sm:p-8">
            {/* État de la compétition */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                  État de la compétition
                </span>
                <span className="font-mono text-xs text-zinc-700">┐</span>
              </div>

              <div className="mt-6 space-y-6">
                {[
                  { v: board.data?.total_players ?? 0, l: "Joueurs" },
                  { v: board.data?.total_challenges ?? 0, l: "Challenges" },
                  { v: board.data?.total_solves ?? 0, l: "Flags capturés" },
                ].map((s, i) => (
                  <div key={s.l}>
                    {i > 0 && <div className="mb-6 border-t border-zinc-800/50" />}
                    <div className="font-mono text-5xl font-black tabular-nums text-zinc-100">{s.v}</div>
                    <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">{s.l}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA */}
            <div className="mt-8 space-y-3">
              <Link
                href={ctaHref}
                className="group flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3.5 font-semibold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover hover:shadow-[0_10px_30px_-10px_rgba(239,68,68,0.7)]"
              >
                {user ? "Accéder aux challenges" : "Rejoindre la course"}
                <span className="transition-transform group-hover:translate-x-0.5">↗</span>
              </Link>
              <Link
                href="/regles/"
                className="block w-full text-center font-mono text-sm text-zinc-400 underline decoration-zinc-700 underline-offset-4 transition hover:text-zinc-200 hover:decoration-zinc-500"
              >
                Lire les règles
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- Domaines --------------------------- */}
      {categories.data && categories.data.length > 0 ? (
        <DomainsUniverse categories={categories.data} />
      ) : null}

      {/* ------------------------------- CTA ------------------------------ */}
      <section className="animate-fade-up rounded-xl border border-zinc-800/80 bg-gradient-to-r from-brand/[0.07] via-zinc-950/80 to-red-950/20 p-8 text-center backdrop-blur-sm">
        <h2 className="text-xl font-semibold">{user ? "Le prochain flag t'attend." : "Crée ton compte. Entre en piste."}</h2>
        <p className="mt-2 text-sm text-zinc-400">
          {user ? "Reprends la grille là où tu l'as laissée." : "L'inscription prend 30 secondes : aucun outil à installer pour commencer."}
        </p>
        <Link
          href={ctaHref}
          className="animate-glow mt-5 inline-block rounded-lg bg-accent px-6 py-2.5 font-semibold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover"
        >
          {user ? "Ouvrir les challenges" : "Rejoindre la course"}
        </Link>
      </section>
    </div>
  );
}
