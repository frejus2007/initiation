"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Countdown } from "@/components/Countdown";
import { CategoryIcon } from "@/components/CategoryIcon";

/* Page d'accueil, construite sur le modèle de beninctf : héros centré avec le
   logo flottant, présentation de la course, trois piliers, les domaines,
   puis un appel à l'action final. */

const FEATURES = [
  {
    title: "Remonte les traces",
    text: "Web, crypto, forensic, reverse, Linux, réseau, OSINT, PWN : chaque catégorie ouvre ses propres pièces à analyser — fichiers, services, échanges à décrypter.",
    icon: "⌖",
    accent: "blue" as const,
  },
  {
    title: "Un flag, une preuve",
    text: "Chaque flag validé rapporte ses points, une seule fois. Le premier à résoudre un défi décroche le premier sang, affiché sur la grille.",
    icon: "⚑",
    accent: "red" as const,
  },
  {
    title: "Progresse avec ta classe",
    text: "Le classement suit la progression de chacun en direct : un repère pour avancer ensemble. Des indices existent, mais certains coûtent des points : à toi de doser.",
    icon: "↗",
    accent: "blue" as const,
  },
];

const ACCENT = {
  blue: "bg-brand/10 text-brand border-brand/25",
  red: "bg-red-500/10 text-red-400 border-red-500/20",
};

export default function HomePage() {
  const { user } = useAuth();
  const categories = useAsync(() => api.categories());
  const board = useAsync(() => api.scoreboard());
  const settings = useAsync(() => api.settings());
  const ctaHref = user ? "/defis/" : "/inscription/";

  return (
    <div className="space-y-16">
      {/* ------------------------------ Héros ----------------------------- */}
      <section className="animate-fade-up pt-6 text-center">
        <div className="mx-auto mb-6 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.webp" alt="PIGHACK — le phénix" width={480} height={716}
            className="h-auto w-44 animate-float drop-shadow-[0_0_40px_rgba(59,157,255,0.3)] sm:w-52"
          />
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
            Comprendre la course
          </Link>
        </div>

        {settings.data?.countdown_target ? (
          <div className="mx-auto mt-10 max-w-3xl animate-fade-up" style={{ animationDelay: "400ms" }}>
            <Countdown target={settings.data.countdown_target} />
          </div>
        ) : null}

        {board.data ? (
          <div className="mx-auto mt-10 grid max-w-3xl animate-fade-up grid-cols-3 gap-3" style={{ animationDelay: "450ms" }}>
            {[
              { v: board.data.total_players, l: "Joueurs" },
              { v: board.data.total_challenges, l: "Challenges" },
              { v: board.data.total_solves, l: "Flags capturés" },
            ].map((s) => (
              <div key={s.l} className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-4 backdrop-blur-sm">
                <div className="font-mono text-2xl font-bold text-zinc-100 sm:text-3xl">{s.v}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-zinc-500 sm:text-xs">{s.l}</div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* ----------------------------- La course -------------------------- */}
      <section
        id="course"
        className="animate-fade-up scroll-mt-24 rounded-xl border border-zinc-800/80 bg-gradient-to-r from-brand/[0.07] via-zinc-950/80 to-red-950/20 p-8 backdrop-blur-sm"
      >
        <h2 className="text-center text-xl font-semibold">La course</h2>
        <div className="mx-auto mt-4 max-w-3xl space-y-3 text-sm leading-relaxed text-zinc-400">
          <p>
            <span className="text-zinc-200">Format Jeopardy, en solo.</span> Les défis sont rangés par catégorie et
            par palier de points, de <span className="text-brand">100</span> à <span className="text-red-400">500</span>.
            Plus le palier est haut, plus le défi est corsé — et plus il rapporte.
          </p>
          <p>
            Chaque défi cache un flag au format <span className="font-mono text-zinc-200">PGH{"{...}"}</span>. La
            validation est immédiate, les points sont fixes et ne baissent jamais, et le{" "}
            <span className="text-red-400">premier sang</span> revient au premier joueur qui résout un défi.
          </p>
          <p className="text-zinc-500">
            Les challenges sont accessibles une fois connecté. <Link href="/regles/" className="text-zinc-300 underline-offset-4 hover:text-red-400 hover:underline">Lire les règles</Link>
          </p>
        </div>
      </section>

      {/* ----------------------------- Piliers ---------------------------- */}
      <section className="grid gap-5 sm:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div
            key={f.title}
            className="card-hover animate-fade-up rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-6 backdrop-blur-sm"
            style={{ animationDelay: `${400 + i * 120}ms` }}
          >
            <span className={`mb-3 grid h-10 w-10 animate-float place-items-center rounded-lg border text-lg ${ACCENT[f.accent]}`}>{f.icon}</span>
            <h2 className="mb-2 font-semibold text-white">{f.title}</h2>
            <p className="text-sm leading-relaxed text-zinc-400">{f.text}</p>
          </div>
        ))}
      </section>

      {/* ----------------------------- Domaines --------------------------- */}
      {categories.data && categories.data.length > 0 ? (
        <section className="animate-fade-up">
          <h2 className="mb-4 text-center text-xl font-semibold">Les domaines de la course</h2>
          <div className="flex flex-wrap justify-center gap-2">
            {categories.data.slice().sort((a, b) => a.order_index - b.order_index).map((c) => (
              <Link
                key={c.id}
                href={`/defis/?cat=${encodeURIComponent(c.slug)}`}
                className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950/60 px-4 py-2 text-sm text-zinc-300 backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-brand/40 hover:text-brand-hover hover:shadow-[0_8px_24px_-12px_rgba(59,157,255,0.45)]"
                title={c.description}
              >
                <span style={{ color: c.accent }}><CategoryIcon slug={c.slug} className="h-4 w-4" /></span>
                {c.name}
              </Link>
            ))}
          </div>
        </section>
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
