import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Règles" };

const RULES: { title: string; body: React.ReactNode }[] = [
  {
    title: "Format",
    body: <>L&apos;entraînement est individuel : chaque joueur valide les défis qu&apos;il résout lui-même. Il n&apos;y a ni équipe, ni partage de points.</>,
  },
  {
    title: "Scoring",
    body: <>Chaque défi vaut un nombre de points fixé à l&apos;avance (de 100 à 500). Les points sont <strong>statiques</strong> : un défi ne perd pas de valeur au fil des résolutions, et ne rapporte ses points qu&apos;une seule fois par joueur.</>,
  },
  {
    title: "Indices",
    body: <>Certains défis proposent des indices payants. Le coût est retiré du score au moment du déblocage, <strong>une seule fois</strong> : rouvrir un indice déjà acheté ne coûte rien. Un indice gratuit ne fait jamais baisser le score, et le score ne descend jamais sous zéro.</>,
  },
  {
    title: "Premier sang",
    body: <>Le premier joueur à valider un défi décroche le « premier sang ». Ce statut est affiché sur la grille et sur la fiche du défi.</>,
  },
  {
    title: "Flags",
    body: <>Les flags suivent le format <code className="rounded border border-line bg-surface-3 px-1.5 py-0.5 font-mono text-[0.85em] text-fg">PGH{"{...}"}</code>, rappelé sur chaque fiche. La validation est automatique et immédiate. Certains défis limitent le nombre de tentatives.</>,
  },
  {
    title: "Conduite attendue",
    body: <>Les défis se résolvent à la main ou avec les outils habituels d&apos;un CTF. Toute attaque contre l&apos;infrastructure de la plateforme, tout accès à un système hors du périmètre de l&apos;exercice, le brute-force des formulaires ou la divulgation de flags entraîne l&apos;exclusion du classement.</>,
  },
];

export default function ReglesPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <PageHeader title="Règles de la plateforme" description="Ce qu'il faut savoir avant de capturer votre premier flag." />
      <Card className="divide-y divide-line">
        {RULES.map((r, i) => (
          <section key={r.title} className="flex gap-4 px-5 py-5 sm:px-6">
            <span className="mt-0.5 font-mono text-sm text-brand tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h2 className="font-semibold">{r.title}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-fg-dim [&_strong]:font-semibold [&_strong]:text-fg">{r.body}</p>
            </div>
          </section>
        ))}
      </Card>
      <p className="mt-6 text-center text-sm text-fg-mute">Le bon flag est le seul qui compte. Bonne chasse.</p>
    </div>
  );
}
