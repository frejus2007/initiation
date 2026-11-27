"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import { cx, DIFFICULTY_LABEL } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { useTilt } from "@/lib/useTilt";
import type { Category, ChallengeListItem } from "@/lib/types";
import { Alert, Skeleton } from "@/components/ui";
import { CategoryBadgeIcon, CategoryIcon, DifficultyBar, SolvedStamp } from "@/components/CategoryIcon";
import { IconDroplet } from "@/components/icons";
import { LockedScreen } from "@/components/LockedScreen";

export default function DefisPage() {
  return <Suspense fallback={<GridSkeleton />}><Guarded /></Suspense>;
}

/* Sans compte, aucun accès : la garde redirige vers la connexion (et l'API
   refuse de toute façon la liste aux visiteurs anonymes). */
function Guarded() {
  const user = useRequireAuth();
  return user ? <Defis /> : <GridSkeleton />;
}

function Defis() {
  useDocumentTitle("Challenges");
  const router = useRouter();
  const params = useSearchParams();
  const activeCat = params.get("cat");
  const [hideSolved, setHideSolved] = useState(false);

  const challenges = useAsync(() => api.challenges());
  const categories = useAsync(() => api.categories());
  const settings = useAsync(() => api.settings());

  const groups = useMemo(() => {
    const list = challenges.data ?? [];
    const map = new Map<number, ChallengeListItem[]>();
    list.forEach((c) => map.set(c.category_id, [...(map.get(c.category_id) ?? []), c]));
    const known: Category[] = (categories.data ?? []).filter((c) => map.has(c.id));
    map.forEach((items, id) => {
      if (!known.some((k) => k.id === id)) {
        const f = items[0];
        known.push({ id, slug: f.category_slug, name: f.category_name, description: "", accent: f.category_accent, order_index: 999 });
      }
    });
    return known
      .sort((a, b) => a.order_index - b.order_index)
      .map((cat) => ({ cat, items: map.get(cat.id)!.slice().sort((a, b) => a.points - b.points || a.title.localeCompare(b.title)) }));
  }, [challenges.data, categories.data]);

  const all = challenges.data ?? [];
  const solved = all.filter((c) => c.solved);
  const earned = solved.reduce((s, c) => s + c.points, 0);
  const visible = groups
    .filter((g) => !activeCat || g.cat.slug === activeCat)
    .map((g) => ({ ...g, items: hideSolved ? g.items.filter((c) => !c.solved) : g.items }))
    .filter((g) => g.items.length > 0);

  const setCat = (slug: string | null) => router.replace(slug ? `/defis/?cat=${encodeURIComponent(slug)}` : "/defis/", { scroll: false });

  const locked = settings.data && !settings.data.challenges_open;

  if (challenges.loading && !challenges.data && !locked) return <GridSkeleton />;

  if (locked) return <LockedScreen />;

  return (
    <div className="space-y-8">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-red-400">Grille Jeopardy</p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">Challenges</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Une colonne par catégorie, un palier par difficulté. Chaque flag rapporte ses points une seule fois.
          </p>
        </div>
        {all.length > 0 ? (
          <div className="flex gap-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-2.5 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Résolus</p>
              <p className="font-mono text-lg font-bold text-zinc-100">{solved.length}<span className="text-sm text-zinc-500">/{all.length}</span></p>
            </div>
            <div className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-2.5 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Points</p>
              <p className="font-mono text-lg font-bold text-red-400">{earned}</p>
            </div>
          </div>
        ) : null}
      </header>

      {challenges.error ? <Alert tone="danger">{challenges.error}</Alert> : null}

      {all.length === 0 && !challenges.error ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-12 text-center">
          <h2 className="text-lg font-semibold">Aucun challenge publié pour le moment</h2>
          <p className="mt-2 text-sm text-zinc-500">Les épreuves arrivent bientôt. Reste dans les parages.</p>
        </div>
      ) : (
        <>
          <div className="flex animate-fade-up flex-wrap items-center gap-2">
            <Chip active={!activeCat} onClick={() => setCat(null)}>Toutes <span className="font-mono text-zinc-500">{all.length}</span></Chip>
            {groups.map(({ cat, items }) => (
              <Chip key={cat.id} active={activeCat === cat.slug} onClick={() => setCat(cat.slug)}>
                <span style={{ color: cat.accent }}><CategoryIcon slug={cat.slug} className="h-3.5 w-3.5" /></span>
                {cat.name} <span className="font-mono text-zinc-500">{items.length}</span>
              </Chip>
            ))}
            <label className="ml-auto flex cursor-pointer select-none items-center gap-2 text-sm text-zinc-400">
              <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} className="h-4 w-4 accent-red-500" />
              Masquer les résolus
            </label>
          </div>

          {visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
              Tout est résolu dans cette sélection. Bien joué !
            </div>
          ) : (
            <div className="space-y-10">
              {visible.map(({ cat, items }, gi) => (
                <section key={cat.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(gi, 6) * 80}ms` }} aria-labelledby={`cat-${cat.slug}`}>
                  <div className="mb-4 flex items-center gap-3 border-b border-zinc-800 pb-3">
                    <CategoryBadgeIcon slug={cat.slug} color={cat.accent} size="sm" />
                    <div className="min-w-0 flex-1">
                      <h2 id={`cat-${cat.slug}`} className="text-lg font-semibold">{cat.name}</h2>
                      {cat.description ? <p className="truncate text-xs text-zinc-500">{cat.description}</p> : null}
                    </div>
                    <span className="font-mono text-xs text-zinc-500">{items.filter((c) => c.solved).length}/{items.length}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                    {items.map((c) => <ChallengeCard key={c.id} c={c} />)}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition",
        active ? "border-red-500/50 bg-red-500/10 text-zinc-100" : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-brand/40 hover:text-brand-hover",
      )}
    >
      {children}
    </button>
  );
}

function ChallengeCard({ c }: { c: ChallengeListItem }) {
  const tilt = useTilt<HTMLAnchorElement>(9);
  return (
    <div className="tilt3d">
      <Link
        ref={tilt.ref}
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        href={`/defi/?slug=${encodeURIComponent(c.slug)}`}
        className={cx(
          "tilt3d-card group relative flex min-h-[150px] flex-col overflow-hidden rounded-xl border p-4 backdrop-blur-sm",
          c.solved ? "border-red-500/40 bg-red-500/5" : "border-zinc-800/80 bg-zinc-950/60",
        )}
      >
        <span className="tilt3d-glow" aria-hidden />
        <div className="relative flex items-start justify-between gap-2">
          <span className="tilt3d-pop font-mono text-3xl font-bold text-red-400">{c.points}</span>
          {c.solved ? <SolvedStamp className="mt-1" /> : null}
        </div>
        <h3 className="relative mt-2 line-clamp-2 font-sans text-[15px] font-semibold leading-snug text-zinc-100">{c.title}</h3>
        <div className="relative mt-auto pt-4">
          <div className="flex items-center justify-between gap-2">
            <DifficultyBar difficulty={c.difficulty} />
            <span className="flex items-center gap-1.5 text-xs text-zinc-500">
              {c.first_blood ? <span className="text-red-400" title={`Premier sang : ${c.first_blood}`}><IconDroplet size={13} /></span> : null}
              <span title="Résolutions">{c.solve_count} ✓</span>
            </span>
          </div>
          <p className="mt-1.5 text-[11px] uppercase tracking-wider text-zinc-500">{DIFFICULTY_LABEL[c.difficulty] ?? c.difficulty}</p>
        </div>
      </Link>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-56" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-[150px] rounded-xl bg-zinc-900/60" />)}
      </div>
    </div>
  );
}
