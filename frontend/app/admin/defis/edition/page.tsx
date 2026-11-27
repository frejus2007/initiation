"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { cx, DIFFICULTY_LABEL, formatSize } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { markdown } from "@/lib/markdown";
import { setFlash } from "@/lib/flash";
import type { Category, ChallengeAdmin, ChallengeInput, Difficulty, HintInput } from "@/lib/types";
import {
  Alert, Button, Card, CardHeader, ConfirmDialog, Field, Input, PageHeader, Select, Skeleton, Textarea,
} from "@/components/ui";
import { IconArrowLeft, IconFile, IconPlus, IconTrash } from "@/components/icons";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard", "insane"];
const DEFAULT_POINTS: Record<Difficulty, number> = { easy: 100, medium: 200, hard: 300, insane: 500 };

interface FormState extends ChallengeInput {
  hints: HintInput[];
}

function emptyForm(categories: Category[]): FormState {
  return {
    title: "", description: "", course: "", category_id: categories[0]?.id ?? 0, difficulty: "easy", points: 100,
    flag: "", flag_format: "PGH{...}", target_type: "file", target_url: "", author_name: "",
    status: "hidden", max_attempts: null, hints: [],
  };
}

function fromChallenge(c: ChallengeAdmin): FormState {
  return {
    title: c.title, description: c.description, course: c.course, category_id: c.category_id, difficulty: c.difficulty,
    points: c.points, flag: c.flag, flag_format: c.flag_format || "PGH{...}", target_type: c.target_type,
    target_url: c.target_url, author_name: c.author_name, status: c.status, max_attempts: c.max_attempts,
    hints: c.hints.slice().sort((a, b) => a.order_index - b.order_index)
      .map((h) => ({ content: h.content ?? "", cost: h.cost, order_index: h.order_index })),
  };
}

const sameHints = (a: HintInput[], b: HintInput[]) =>
  a.length === b.length && a.every((h, i) => h.content === b[i].content && h.cost === b[i].cost);

export default function EditionPage() {
  return <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}><Edition /></Suspense>;
}

function Edition() {
  const params = useSearchParams();
  const id = params.get("id") ? Number(params.get("id")) : null;
  const categories = useAsync(() => api.admin.categories());
  const challenge = useAsync<ChallengeAdmin | null>(
    async () => (id ? (await api.admin.challenges()).find((c) => c.id === id) ?? null : null),
    [id],
  );
  useDocumentTitle(id ? "Modifier un défi" : "Nouveau défi");

  if (categories.loading || challenge.loading) return <Skeleton className="h-96 rounded-xl" />;
  if (categories.error || challenge.error) return <Alert tone="danger">{categories.error || challenge.error}</Alert>;
  if (id && !challenge.data) return <Alert tone="danger">Défi introuvable (supprimé ?). <Link href="/admin/defis/" className="underline">Retour à la liste</Link></Alert>;
  if (!categories.data?.length) {
    return <Alert tone="warn">Créez d&apos;abord une catégorie. <Link href="/admin/categories/" className="underline">Gérer les catégories</Link></Alert>;
  }

  return (
    <Editor
      key={challenge.data?.id ?? "new"}
      categories={categories.data}
      initial={challenge.data}
      onSaved={challenge.setData}
    />
  );
}

function Editor({ categories, initial, onSaved }: {
  categories: Category[]; initial: ChallengeAdmin | null; onSaved: (c: ChallengeAdmin) => void;
}) {
  const router = useRouter();
  const editing = !!initial;
  const [form, setForm] = useState<FormState>(() => (initial ? fromChallenge(initial) : emptyForm(categories)));
  const [queued, setQueued] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [confirmHints, setConfirmHints] = useState(false);
  const originalHints = useRef(initial ? fromChallenge(initial).hints : []);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const validate = (): string | null => {
    if (form.title.trim().length < 2) return "Le titre doit contenir au moins 2 caractères.";
    if (!form.flag.trim()) return "Le flag est obligatoire.";
    if (form.target_type === "url" && !/^https?:\/\//.test(form.target_url.trim())) return "Indiquez une adresse de cible valide (http:// ou https://).";
    if (form.target_type === "simulator" && !/^pighack:\/\//.test(form.target_url.trim())) return "Indiquez un lien simulateur pighack://mission/... valide.";
    if (form.hints.some((h) => !h.content.trim())) return "Un indice est vide : complétez-le ou retirez-le.";
    return null;
  };

  const save = async (replaceHints: boolean) => {
    setBusy(true);
    setError(null);
    const payload: ChallengeInput = {
      title: form.title.trim(), description: form.description, course: form.course, category_id: form.category_id,
      difficulty: form.difficulty, points: form.points, flag: form.flag.trim(),
      flag_format: form.flag_format.trim() || "PGH{...}", target_type: form.target_type,
      target_url: ["url", "simulator"].includes(form.target_type) ? form.target_url.trim() : "",
      author_name: form.author_name.trim(), status: form.status, max_attempts: form.max_attempts,
    };
    const hints = form.hints.map((h, i) => ({ content: h.content.trim(), cost: h.cost, order_index: i + 1 }));
    try {
      let saved = editing ? await api.admin.updateChallenge(initial!.id, payload) : await api.admin.createChallenge(payload);
      if (replaceHints) {
        if (editing) await api.admin.clearHints(saved.id);
        for (const h of hints) await api.admin.addHint(saved.id, h);
      }
      const failed: string[] = [];
      for (const f of queued) {
        try { await api.admin.uploadFile(saved.id, f); } catch { failed.push(f.name); }
      }
      saved = (await api.admin.challenges()).find((c) => c.id === saved.id) ?? saved;
      // Enregistrement réussi : retour à la liste des challenges, avec un
      // message affiché en haut de celle-ci.
      setFlash({
        tone: failed.length ? "warn" : "ok",
        text: failed.length
          ? `« ${saved.title} » enregistré, mais l'envoi a échoué pour : ${failed.join(", ")}.`
          : editing ? `« ${saved.title} » a été modifié.` : `« ${saved.title} » a été créé.`,
      });
      router.push("/admin/defis/");
      return;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }
    const hintsChanged = !sameHints(form.hints, originalHints.current);
    // Remplacer les indices supprime aussi les déblocages des joueurs :
    // on demande confirmation si le défi en avait déjà.
    if (editing && hintsChanged && originalHints.current.length > 0) { setConfirmHints(true); return; }
    void save(hintsChanged || !editing);
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/defis/" className="mb-5 inline-flex items-center gap-1.5 text-sm text-fg-mute hover:text-fg">
        <IconArrowLeft size={16} /> Tous les défis
      </Link>
      <PageHeader
        title={editing ? initial!.title : "Nouveau défi"}
        description={editing ? <>Slug <code className="font-mono text-fg-dim">{initial!.slug}</code> · {initial!.solve_count} résolution(s)</> : "Le défi est créé masqué : publiez-le quand il est prêt."}
        actions={editing && initial!.status === "active" ? (
          <Link href={`/defi/?slug=${encodeURIComponent(initial!.slug)}`} target="_blank" className="text-sm font-medium text-brand hover:text-brand-hover">Voir côté joueur ↗</Link>
        ) : null}
      />

      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <Card>
          <CardHeader title="Informations" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Titre" htmlFor="f-title" className="sm:col-span-2">
              <Input id="f-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={150} required />
            </Field>
            <Field label="Catégorie" htmlFor="f-cat">
              <Select id="f-cat" value={form.category_id} onChange={(e) => set("category_id", Number(e.target.value))}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Difficulté" htmlFor="f-diff">
              <Select
                id="f-diff" value={form.difficulty}
                onChange={(e) => {
                  const d = e.target.value as Difficulty;
                  // Les points suivent la difficulté tant qu'ils n'ont pas été personnalisés.
                  setForm((f) => ({ ...f, difficulty: d, points: f.points === DEFAULT_POINTS[f.difficulty] ? DEFAULT_POINTS[d] : f.points }));
                }}
              >
                {DIFFICULTIES.map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}
              </Select>
            </Field>
            <Field label="Points" htmlFor="f-pts" hint="Paliers usuels : 100 · 200 · 300 · 400 · 500.">
              <Input id="f-pts" type="number" min={0} max={100000} value={form.points} onChange={(e) => set("points", Number(e.target.value) || 0)} />
            </Field>
            <Field label="Tentatives max par joueur" htmlFor="f-max" hint="Vide = illimité.">
              <Input
                id="f-max" type="number" min={1} max={10000} placeholder="Illimité"
                value={form.max_attempts ?? ""} onChange={(e) => set("max_attempts", e.target.value === "" ? null : Number(e.target.value))}
              />
            </Field>
            <Field label="Auteur" htmlFor="f-author" hint="Affiché publiquement sur la fiche.">
              <Input id="f-author" value={form.author_name} onChange={(e) => set("author_name", e.target.value)} maxLength={80} placeholder="PIGHACK" />
            </Field>
            <Field label="Statut" htmlFor="f-status" hint="« Masqué » retire le défi de la grille sans le supprimer.">
              <Select id="f-status" value={form.status} onChange={(e) => set("status", e.target.value as FormState["status"])}>
                <option value="hidden">Masqué</option>
                <option value="active">Publié</option>
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Énoncé"
            description="Markdown accepté : **gras**, `code`, blocs ```, listes, titres ##."
            action={<Button type="button" size="sm" variant="ghost" onClick={() => setPreview((p) => !p)}>{preview ? "Éditer" : "Aperçu"}</Button>}
          />
          <div className="p-5">
            {preview ? (
              <div className="prose-ctf min-h-[180px] rounded-lg border border-line bg-bg p-4"
                dangerouslySetInnerHTML={{ __html: markdown(form.description) || "<p>Rien à afficher.</p>" }} />
            ) : (
              <Textarea rows={9} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Contexte, consigne, éléments fournis…" aria-label="Énoncé" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Cours rapide" description="Mini-cours affiché aux joueurs (Markdown). Concept, méthode, outils, démarche." />
          <div className="p-5">
            <Textarea rows={10} value={form.course} onChange={(e) => set("course", e.target.value)} placeholder="## Idée&#10;...&#10;## Méthode&#10;..." aria-label="Cours rapide" />
          </div>
        </Card>

        <Card>
          <CardHeader title="Flag" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Flag attendu" htmlFor="f-flag" hint="Jamais affiché aux joueurs.">
              <Input id="f-flag" value={form.flag} onChange={(e) => set("flag", e.target.value)} className="font-mono" autoComplete="off" spellCheck={false} required />
            </Field>
            <Field label="Format affiché" htmlFor="f-fmt" hint="Modèle de saisie montré au joueur.">
              <Input id="f-fmt" value={form.flag_format} onChange={(e) => set("flag_format", e.target.value)} className="font-mono" />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Cible" description="Ce que le joueur doit attaquer ou analyser." />
          <div className="flex flex-col gap-4 p-5">
            <div className="inline-flex self-start rounded-lg border border-line bg-bg p-1" role="radiogroup" aria-label="Type de cible">
              {([["file", "Fichiers à télécharger"], ["url", "Adresse à visiter"], ["simulator", "Scène simulateur"]] as const).map(([v, label]) => (
                <button
                  key={v} type="button" role="radio" aria-checked={form.target_type === v}
                  onClick={() => set("target_type", v)}
                  className={cx("rounded-md px-3 py-1.5 text-sm font-medium", form.target_type === v ? "bg-surface-3 text-fg" : "text-fg-mute hover:text-fg")}
                >
                  {label}
                </button>
              ))}
            </div>
            {["url", "simulator"].includes(form.target_type) ? (
              <Field label="Adresse de la cible" htmlFor="f-url">
                <Input id="f-url" type="url" value={form.target_url} onChange={(e) => set("target_url", e.target.value)} className="font-mono" placeholder={form.target_type === "simulator" ? "pighack://mission/operation-sillage?step=archive-kora" : "https://cible.exemple.bj/"} />
              </Field>
            ) : (
              <Files challenge={initial} queued={queued} setQueued={setQueued} onChange={onSaved} />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Indices"
            description="Coût retiré du score au déblocage, une seule fois. 0 = gratuit."
            action={<Button type="button" size="sm" onClick={() => set("hints", [...form.hints, { content: "", cost: 0, order_index: form.hints.length + 1 }])}><IconPlus size={15} /> Ajouter</Button>}
          />
          <div className="flex flex-col gap-3 p-5">
            {form.hints.length === 0 ? <p className="text-sm text-fg-mute">Aucun indice.</p> : null}
            {form.hints.map((h, i) => (
              <div key={i} className="grid gap-2 rounded-lg border border-line bg-surface-2/50 p-3 sm:grid-cols-[minmax(0,1fr)_120px_auto] sm:items-start">
                <Textarea
                  rows={2} value={h.content} placeholder={`Indice ${i + 1}`} aria-label={`Contenu de l'indice ${i + 1}`}
                  onChange={(e) => set("hints", form.hints.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))}
                />
                <div className="relative">
                  <Input
                    type="number" min={0} value={h.cost} aria-label={`Coût de l'indice ${i + 1}`} className="pr-10"
                    onChange={(e) => set("hints", form.hints.map((x, j) => (j === i ? { ...x, cost: Math.max(0, Number(e.target.value) || 0) } : x)))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-fg-mute">pts</span>
                </div>
                <Button type="button" variant="ghost" size="md" onClick={() => set("hints", form.hints.filter((_, j) => j !== i))} aria-label={`Retirer l'indice ${i + 1}`}>
                  <IconTrash size={16} />
                </Button>
              </div>
            ))}
          </div>
        </Card>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <div className="sticky bottom-0 -mx-4 flex justify-end gap-3 border-t border-line bg-bg/95 px-4 py-3 sm:-mx-8 sm:px-8">
          <Button type="button" variant="ghost" onClick={() => router.push("/admin/defis/")}>Annuler</Button>
          <Button type="submit" variant="primary" loading={busy}>{editing ? "Enregistrer" : "Créer le défi"}</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmHints}
        title="Remplacer les indices ?"
        confirmLabel="Remplacer"
        tone="danger"
        busy={busy}
        onConfirm={() => { setConfirmHints(false); void save(true); }}
        onCancel={() => setConfirmHints(false)}
      >
        Les indices actuels seront supprimés puis recréés. Les joueurs qui les avaient débloqués devront les débloquer à nouveau (sans être remboursés).
      </ConfirmDialog>
    </div>
  );
}

/* ------------------------------- Fichiers ----------------------------- */

function Files({ challenge, queued, setQueued, onChange }: {
  challenge: ChallengeAdmin | null; queued: File[]; setQueued: (f: File[]) => void; onChange: (c: ChallengeAdmin) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<{ id: number; name: string } | null>(null);
  const [files, setFiles] = useState(challenge?.files ?? []);

  useEffect(() => { setFiles(challenge?.files ?? []); }, [challenge]);

  const refresh = async () => {
    if (!challenge) return;
    const fresh = (await api.admin.challenges()).find((c) => c.id === challenge.id);
    if (fresh) { setFiles(fresh.files); onChange(fresh); }
  };

  // En édition, l'envoi est immédiat ; en création, les fichiers attendent l'id du défi.
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    if (!challenge) { setQueued([...queued, ...picked]); return; }
    setBusy(true);
    setError(null);
    try {
      for (const f of picked) await api.admin.uploadFile(challenge.id, f);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    if (!challenge || !toDelete) return;
    setBusy(true);
    try {
      await api.admin.deleteFile(challenge.id, toDelete.id);
      await refresh();
      setToDelete(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {files.length || queued.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <IconFile size={16} className="text-fg-mute" />
              <span className="min-w-0 flex-1 truncate font-mono">{f.original_name}</span>
              <span className="text-xs text-fg-mute">{formatSize(f.size)}</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setToDelete({ id: f.id, name: f.original_name })} aria-label={`Supprimer ${f.original_name}`}>
                <IconTrash size={15} />
              </Button>
            </li>
          ))}
          {queued.map((f, i) => (
            <li key={`q-${i}`} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <IconFile size={16} className="text-fg-mute" />
              <span className="min-w-0 flex-1 truncate font-mono">{f.name}</span>
              <span className="text-xs text-warn">envoyé à la création</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setQueued(queued.filter((_, j) => j !== i))} aria-label={`Retirer ${f.name}`}>
                <IconTrash size={15} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-mute">Aucun fichier.</p>
      )}
      <div>
        <input ref={input} type="file" multiple className="hidden" onChange={(e) => add(e.target.files)} />
        <Button type="button" size="sm" onClick={() => input.current?.click()} loading={busy}><IconPlus size={15} /> Ajouter des fichiers</Button>
        <p className="mt-2 text-xs text-fg-mute">50 Mo maximum par fichier. Le nom d&apos;origine est conservé pour le joueur.</p>
      </div>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <ConfirmDialog
        open={!!toDelete} title={`Supprimer « ${toDelete?.name ?? ""} » ?`} confirmLabel="Supprimer" tone="danger"
        busy={busy} onConfirm={remove} onCancel={() => setToDelete(null)}
      >
        Le fichier ne sera plus téléchargeable par les joueurs.
      </ConfirmDialog>
    </div>
  );
}
