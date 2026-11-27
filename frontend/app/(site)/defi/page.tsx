"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { currentPath, loginHref, useAuth, useRequireAuth } from "@/lib/auth";
import { cx, DIFFICULTY_LABEL, formatSize } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { markdown } from "@/lib/markdown";
import type { ChallengeDetail, Hint } from "@/lib/types";
import { Tickets } from "@/components/Tickets";
import { ConfirmDialog, Skeleton } from "@/components/ui";
import { CategoryBadgeIcon, DifficultyBar, SolvedStamp } from "@/components/CategoryIcon";
import { IconBulb, IconDownload, IconDroplet, IconExternal, IconFile, IconFlag } from "@/components/icons";
import { HelpTicket } from "@/components/HelpTicket";
import { LockedScreen } from "@/components/LockedScreen";

/* Titre de section des cartes, identique à beninctf. */
const SECTION_TITLE = "mb-4 flex items-center gap-2 border-b border-zinc-800 pb-3 text-xs font-semibold uppercase tracking-[0.25em] text-zinc-400";
const CARD = "rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 backdrop-blur-sm";

export default function DefiPage() {
  return <Suspense fallback={<DetailSkeleton />}><Guarded /></Suspense>;
}

function Guarded() {
  const user = useRequireAuth();
  return user ? <Defi /> : <DetailSkeleton />;
}

function Defi() {
  const params = useSearchParams();
  const router = useRouter();
  const slug = params.get("slug");
  useEffect(() => { if (!slug) router.replace("/defis/"); }, [slug, router]);

  const challenge = useAsync<ChallengeDetail | null>(() => (slug ? api.challenge(slug) : Promise.resolve(null)), [slug]);
  const settings = useAsync(() => api.settings());
  useDocumentTitle(challenge.data?.title);

  const locked = settings.data && !settings.data.challenges_open;

  if (!slug || (challenge.loading && !challenge.data && !locked)) return <DetailSkeleton />;
  if (locked) return <LockedScreen />;
  if (challenge.error || !challenge.data) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/60 p-10 text-center">
        <h1 className="text-xl font-semibold">Dossier introuvable</h1>
        <p className="mt-2 text-sm text-zinc-400">{challenge.error || "Ce challenge n'existe pas ou n'est plus publié."}</p>
        <Link href="/defis/" className="mt-5 inline-block text-sm text-red-400 hover:underline">← Retour aux challenges</Link>
      </div>
    );
  }

  const c = challenge.data;
  const update = (patch: Partial<ChallengeDetail>) => challenge.setData((prev) => ({ ...(prev as ChallengeDetail), ...patch }));
  const open = settings.data?.challenges_open ?? true;
  const remaining = c.max_attempts === null ? null : Math.max(0, c.max_attempts - c.attempts_used);
  const dossier = String(c.id).padStart(2, "0");

  return (
    <>
      <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs">
        <Link href="/defis/" className="font-semibold uppercase tracking-[0.2em] text-zinc-500 transition hover:text-red-400">Challenges</Link>
        <span className="text-zinc-700">/</span>
        <span className="font-mono text-zinc-400">DOSSIER N° {dossier}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
        <article className="space-y-6 lg:col-span-2">
          <header className={cx("relative animate-fade-up rounded-xl border p-6 backdrop-blur-sm", c.solved ? "border-red-500/40 bg-red-500/5" : "border-zinc-800 bg-zinc-900/60")}>
            {c.solved ? <SolvedStamp className="absolute right-5 top-5" /> : null}
            <div className="flex items-start gap-4">
              <CategoryBadgeIcon slug={c.category_slug} color={c.category_accent} size="lg" />
              <div className={cx("min-w-0 flex-1", c.solved && "pr-24")}>
                <p className="font-mono text-[11px] tracking-[0.25em] text-zinc-500">DOSSIER N° {dossier}</p>
                <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">{c.title}</h1>
                <p className="mt-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: c.category_accent }}>{c.category_name}</p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-zinc-800 pt-5 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Difficulté</dt>
                <dd className="mt-2">
                  <DifficultyBar difficulty={c.difficulty} size="md" />
                  <p className="mt-1.5 text-sm text-zinc-300">{DIFFICULTY_LABEL[c.difficulty] ?? c.difficulty}</p>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Points</dt>
                <dd className="mt-1.5 font-mono text-2xl font-bold text-red-400">{c.points}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Résolutions</dt>
                <dd className="mt-1.5 font-mono text-2xl font-bold text-zinc-100">{c.solve_count}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Tentatives</dt>
                <dd className={cx("mt-1.5 font-mono text-2xl font-bold", remaining === 0 ? "text-red-400" : "text-zinc-100")}>
                  {remaining === null ? "∞" : <>{remaining}<span className="text-base font-medium text-zinc-500">/{c.max_attempts}</span></>}
                </dd>
              </div>
            </dl>

            <p className="mt-5 border-t border-zinc-800 pt-4 text-xs text-zinc-500">
              Auteur : <span className="text-zinc-300">{c.author_name || "PIGHACK"}</span>
            </p>
          </header>

          {c.first_blood ? (
            <div className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-gradient-to-r from-red-500/10 to-transparent px-5 py-3">
              <span className="text-red-400"><IconDroplet size={18} /></span>
              <p className="text-sm text-zinc-300">Premier sang : <span className="font-semibold text-red-400">{c.first_blood}</span></p>
            </div>
          ) : null}

          <section className={CARD}>
            <h2 className={SECTION_TITLE}>Énoncé</h2>
            {c.description
              ? <div className="prose-ctf" dangerouslySetInnerHTML={{ __html: markdown(c.description) }} />
              : <p className="text-sm text-zinc-500">Aucun énoncé.</p>}
          </section>

          {c.course ? (
            <section className="rounded-xl border border-brand/30 bg-brand/[0.05] p-6 backdrop-blur-sm">
              <h2 className="mb-4 flex items-center gap-2 border-b border-brand/20 pb-3 text-xs font-semibold uppercase tracking-[0.25em] text-brand">
                <IconBulb size={15} /> Cours rapide
              </h2>
              <div className="prose-ctf" dangerouslySetInnerHTML={{ __html: markdown(c.course) }} />
            </section>
          ) : null}

          <Target c={c} />

          <FlagForm
            c={c} open={open} remaining={remaining}
            onSolved={(n) => update({ solved: true, solve_count: c.solve_count + 1, attempts_used: n })}
            onAttempt={(n) => update({ attempts_used: n })}
          />
        </article>

        <aside className="space-y-6">
          <Hints c={c} onReveal={(h) => update({ hints: c.hints.map((x) => (x.id === h.id ? h : x)) })} />
          <div className={CARD}>
            <h2 className={SECTION_TITLE}>Règles du dossier</h2>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>Format du flag : <span className="font-mono text-zinc-200">{c.flag_format || "PGH{...}"}</span></li>
              <li>Les points ne sont comptés qu&apos;une fois.</li>
              <li>Un indice payant est débité une seule fois.</li>
            </ul>
          </div>
          <HelpTicket challengeId={c.id} organizerId={c.organizer_id} organizerName={c.author_name} />
        </aside>
      </div>
    </>
  );
}

/* --------------------------------- Cible ------------------------------ */

function Target({ c }: { c: ChallengeDetail }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  if (c.target_type === "simulator") {
    const target = c.target_url || "pighack://mission/operation-sillage";
    return (
      <section className={CARD}>
        <h2 className={SECTION_TITLE}><IconExternal size={15} /> Station PIGHACK requise</h2>
        <p className="mb-4 text-sm leading-relaxed text-zinc-400">Ce dossier est lié à une scène de la station PIGHACK : téléphone, appels, galerie ou terminal isolé.</p>
        <a href={target} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-accent-hover">
          Ouvrir dans le simulateur PIGHACK <IconExternal size={15} />
        </a>
        <p className="mt-3 font-mono text-xs text-zinc-600">{target}</p>
      </section>
    );
  }
  if (c.target_type === "url" && c.target_url) {
    return (
      <section className={CARD}>
        <h2 className={SECTION_TITLE}><IconExternal size={15} /> Cible</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <code className="min-w-0 break-all font-mono text-sm text-zinc-200">{c.target_url}</code>
          <a href={c.target_url} target="_blank" rel="noopener" referrerPolicy="origin" className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-accent-hover">
            Ouvrir la cible <IconExternal size={15} />
          </a>
        </div>
      </section>
    );
  }
  if (!c.files.length) return null;

  const download = async (id: number) => {
    setBusy(id);
    setError(null);
    try { await api.downloadChallengeFile(c.slug, c.files.find((f) => f.id === id)!); }
    catch (e) { setError(e instanceof Error ? e.message : "Téléchargement impossible."); }
    finally { setBusy(null); }
  };

  return (
    <section className={CARD}>
      <h2 className={SECTION_TITLE}><IconFile size={15} /> Pièces jointes</h2>
      <ul className="flex flex-wrap gap-2">
        {c.files.map((f) => (
          <li key={f.id}>
            <button
              onClick={() => download(f.id)} disabled={busy === f.id}
              className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-300 transition hover:border-red-500/50 hover:text-zinc-100 disabled:opacity-60"
            >
              <IconDownload size={14} className="text-zinc-500" />
              {f.original_name}
              <span className="text-zinc-600">{busy === f.id ? "…" : formatSize(f.size)}</span>
            </button>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p> : null}
    </section>
  );
}

/* --------------------------- Soumission du flag ----------------------- */

function FlagForm({ c, open, remaining, onSolved, onAttempt }: {
  c: ChallengeDetail; open: boolean; remaining: number | null;
  onSolved: (attempts: number) => void; onAttempt: (attempts: number) => void;
}) {
  const { user, adjustPoints } = useAuth();
  const [flag, setFlag] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const isAdmin = user?.role === "admin";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const r = await api.submitFlag(c.slug, flag.trim());
      if (r.correct) {
        if (r.points_awarded) adjustPoints(r.points_awarded);
        setFeedback({ ok: true, text: `Flag correct ! +${r.points_awarded || c.points} pts${r.first_blood ? " — et le premier sang !" : "."}` });
        onSolved(r.attempts_used);
      } else {
        setFeedback({ ok: false, text: r.message || "Flag incorrect." });
        onAttempt(r.attempts_used);
        setFlag("");
        input.current?.focus();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { window.location.href = loginHref(currentPath()); return; }
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Validation impossible." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={CARD}>
      <h2 className={SECTION_TITLE}><IconFlag size={15} className="text-red-400" /> Soumettre un flag</h2>
      {c.solved ? (
        <p className="rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-sm text-brand-hover">
          {feedback?.ok ? feedback.text : `Challenge résolu : ${c.points} pts comptabilisés.`}{" "}
          <Link href="/defis/" className="font-semibold underline-offset-4 hover:underline">Challenge suivant →</Link>
        </p>
      ) : remaining === 0 ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          Nombre maximal de tentatives atteint pour ce challenge. Tu ne peux plus soumettre de flag.
        </p>
      ) : (
        <>
          {!open ? <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">Les soumissions sont fermées pour le moment.</p> : null}
          {isAdmin ? <p className="mb-3 rounded-lg border border-zinc-700 bg-zinc-950/60 px-3 py-2 text-sm text-zinc-400">Vue organisateur : tes soumissions ne comptent pas au classement.</p> : null}
          <form onSubmit={submit} className="flex flex-wrap gap-2">
            <input
              ref={input} value={flag} onChange={(e) => setFlag(e.target.value)}
              disabled={busy || !open} placeholder={c.flag_format || "PGH{...}"} aria-label="Flag à soumettre"
              autoComplete="off" spellCheck={false}
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none transition focus:border-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit" disabled={busy || !open || !flag.trim()}
              className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Vérification..." : "Valider"}
            </button>
          </form>
          {feedback ? (
            <p className={cx("mt-3 rounded-lg px-3 py-2 text-sm", feedback.ok ? "border border-brand/30 bg-brand/10 text-brand-hover" : "border border-red-500/30 bg-red-500/10 text-red-400")}>
              {feedback.text}
            </p>
          ) : null}
          {remaining !== null ? <p className="mt-3 text-xs text-zinc-500">{remaining} tentative(s) restante(s) sur {c.max_attempts}.</p> : null}
        </>
      )}
    </section>
  );
}

/* -------------------------------- Indices ----------------------------- */

function Hints({ c, onReveal }: { c: ChallengeDetail; onReveal: (h: Hint) => void }) {
  const { adjustPoints } = useAuth();
  const [pending, setPending] = useState<Hint | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hints = c.hints.slice().sort((a, b) => a.order_index - b.order_index);

  const reveal = async (h: Hint) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.revealHint(c.slug, h.id);
      if (r.cost) adjustPoints(-r.cost);
      onReveal(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Déblocage impossible.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <div className={CARD}>
      <h2 className={SECTION_TITLE}><IconBulb size={15} className="text-amber-400" /> Indices</h2>
      {hints.length === 0 ? (
        <p className="text-sm text-zinc-500">Aucun indice pour ce dossier.</p>
      ) : (
        <ul className="space-y-3">
          {hints.map((h, i) => (
            <li key={h.id} className="rounded-lg border border-zinc-800 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-zinc-500">Indice {i + 1}</span>
                {!h.revealed && !c.solved ? (
                  <button
                    onClick={() => (h.cost > 0 ? setPending(h) : void reveal(h))} disabled={busy}
                    className={cx("rounded-md px-2.5 py-1 text-xs font-medium transition disabled:opacity-50",
                      h.cost > 0 ? "bg-amber-500/15 text-amber-400 hover:bg-amber-500/25" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700")}
                  >
                    {h.cost > 0 ? `Débloquer (${h.cost} pts)` : "Afficher"}
                  </button>
                ) : null}
              </div>
              {h.revealed && h.content ? (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">{h.content}</p>
              ) : (
                <p className="mt-2 text-sm italic text-zinc-600">{c.solved && !h.revealed ? "Dossier résolu." : "Indice verrouillé."}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p> : null}
      <ConfirmDialog
        open={!!pending} title="Débloquer cet indice ?" busy={busy}
        confirmLabel={pending ? `Débloquer (−${pending.cost} pts)` : "Débloquer"}
        onConfirm={() => pending && reveal(pending)} onCancel={() => setPending(null)}
      >
        {pending ? <>{pending.cost} points seront retirés de ton score, une seule fois. L&apos;indice restera ensuite visible.</> : null}
      </ConfirmDialog>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Skeleton className="h-56 rounded-xl bg-zinc-900/60" />
        <Skeleton className="h-40 rounded-xl bg-zinc-900/60" />
      </div>
      <Skeleton className="h-48 rounded-xl bg-zinc-900/60" />
    </div>
  );
}
