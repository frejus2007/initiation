"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useHudReveal } from "@/lib/useHudReveal";

const RULES: { num: string; title: string; tag: string; body: React.ReactNode }[] = [
  {
    num: "01",
    title: "Format",
    tag: "MODE : INDIVIDUEL",
    body: "L'entraînement est individuel : chaque joueur valide les défis qu'il résout lui-même. Il n'y a ni équipe, ni partage de points.",
  },
  {
    num: "02",
    title: "Scoring",
    tag: "POINTS : 100 – 500",
    body: <>Chaque défi vaut un nombre de points fixé à l&apos;avance (de 100 à 500). Les points sont <strong className="text-zinc-100">statiques</strong> : un défi ne perd pas de valeur au fil des résolutions, et ne rapporte ses points qu&apos;une seule fois par joueur.</>,
  },
  {
    num: "03",
    title: "Indices",
    tag: "INDICE : PAYANT",
    body: <>Certains défis proposent des indices payants. Le coût est retiré du score au moment du déblocage, <strong className="text-zinc-100">une seule fois</strong> : rouvrir un indice déjà acheté ne coûte rien. Un indice gratuit ne fait jamais baisser le score, et le score ne descend jamais sous zéro.</>,
  },
  {
    num: "04",
    title: "Premier sang",
    tag: "STATUT : PREMIER SANG",
    body: "Le premier joueur à valider un défi décroche le « premier sang ». Ce statut est affiché sur la grille et sur la fiche du défi.",
  },
  {
    num: "05",
    title: "Flags",
    tag: "FORMAT : PGH{...}",
    body: <>Les flags suivent le format <code className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-200">PGH{"{...}"}</code>, rappelé sur chaque fiche. La validation est automatique et immédiate. Certains défis limitent le nombre de tentatives.</>,
  },
  {
    num: "06",
    title: "Conduite attendue",
    tag: "PÉRIMÈTRE : EXERCICE",
    body: "Les défis se résolvent à la main ou avec les outils habituels d'un CTF. Toute attaque contre l'infrastructure de la plateforme, tout accès à un système hors du périmètre de l'exercice, le brute-force des formulaires ou l'automatisation de flags entraîne l'exclusion du classement.",
  },
];

export default function ReglesPage() {
  const { user } = useAuth();
  const ctaHref = user ? "/defis/" : "/inscription/";
  const hudRef = useHudReveal<HTMLElement>();

  return (
    <div className="animate-fade-up">
      {/* ---------------------- En-tête pleine largeur --------------------- */}
      <section ref={hudRef} className="ph-hud -mx-4 overflow-hidden p-0 sm:-mx-8 lg:-mx-16 xl:-mx-24">
        <div className="ph-hud-bg"><div className="ph-glow ph-glow-blue" /><div className="ph-glow ph-glow-red" /></div>
        <div className="ph-hud-sweep" />
        <span className="ph-corner tl" /><span className="ph-corner br" />

        <div className="relative z-[1] p-6 sm:p-10 lg:p-12">
          {/* Surtitre */}
          <div className="mb-5 flex items-center gap-3">
            <span className="h-px w-8 bg-red-500" />
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-red-400">
              Protocole / 02
            </span>
          </div>

          {/* Titre + annotation code */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-zinc-100 sm:text-4xl lg:text-5xl">
                Avant d&apos;entrer sur le terrain<span className="text-red-500">.</span>
              </h1>
              <p className="mt-3 text-sm text-zinc-400 sm:text-base">Six règles pour jouer juste et progresser.</p>
            </div>
            <div className="shrink-0 font-mono text-[10px] leading-relaxed text-zinc-600 lg:text-right">
              <span className="text-zinc-500">PLATEFORME : PIGHACK CTF</span><br />
              // MODE : SOLO<br />
              // RÈGLES : 06
            </div>
          </div>

          {/* Séparateur dossier */}
          <div className="mt-8 flex items-center justify-between border-b border-zinc-700/50 pb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
              Règles de la plateforme
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-600">
              PIGHACK_CTF // Règlement ┐
            </span>
          </div>

          {/* --------------- Grille des 6 règles (2 colonnes) -------------- */}
          <div className="mt-6 grid gap-x-8 gap-y-0 lg:grid-cols-2">
            {RULES.map((r, i) => (
              <div
                key={r.num}
                className={`py-6 ${i < RULES.length - 2 || (i === RULES.length - 2 && RULES.length % 2 === 0) ? "border-b border-zinc-800/50" : ""} ${i === RULES.length - 1 && RULES.length % 2 === 0 ? "" : i === RULES.length - 1 ? "border-b border-zinc-800/50 lg:border-b-0" : ""}`}
              >
                {/* Titre + tag */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-2xl font-black text-red-500 sm:text-3xl">{r.num}</span>
                    <span className="font-mono text-xs text-zinc-600">/</span>
                    <h2 className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">{r.title}</h2>
                  </div>
                  <span className="mt-1 shrink-0 rounded border border-zinc-700/60 bg-zinc-900/50 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-brand">
                    {r.tag} <span className="text-zinc-600">┐</span>
                  </span>
                </div>
                {/* Corps */}
                <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:pl-12">
                  {r.body}
                </p>
              </div>
            ))}
          </div>

          {/* CTA */}
          <Link
            href={ctaHref}
            className="group mt-8 flex w-full items-center gap-2 rounded-lg bg-accent px-6 py-4 text-lg font-bold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover hover:shadow-[0_10px_30px_-10px_rgba(239,68,68,0.7)]"
          >
            Compris. {user ? "Ouvrir les challenges" : "Rejoindre la course"}
            <span className="transition-transform group-hover:translate-x-1">↗</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
