"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import type { CategoryInput } from "@/lib/types";
import { Alert, Button, Card, CardHeader, CategoryDot, EmptyState, Field, Input, PageHeader, Skeleton, Table, Td, Th } from "@/components/ui";
import { IconTag } from "@/components/icons";

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export default function AdminCategoriesPage() {
  useDocumentTitle("Catégories — Administration");
  const cats = useAsync(() => api.admin.categories());
  const challenges = useAsync(() => api.admin.challenges());
  const [form, setForm] = useState<CategoryInput>({ name: "", slug: "", description: "", accent: "#3b8cff", order_index: 1 });
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const count = (id: number) => (challenges.data ?? []).filter((c) => c.category_id === id).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOk(null);
    const slug = form.slug || slugify(form.name);
    if (form.name.trim().length < 2 || slug.length < 2) { setError("Le nom doit contenir au moins 2 caractères."); return; }
    setBusy(true);
    try {
      const created = await api.admin.createCategory({ ...form, name: form.name.trim(), slug });
      cats.setData((prev) => [...(prev ?? []), created]);
      setOk(`Catégorie « ${created.name} » créée.`);
      setForm({ name: "", slug: "", description: "", accent: "#3b8cff", order_index: (cats.data?.length ?? 0) + 2 });
      setSlugTouched(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible.");
    } finally {
      setBusy(false);
    }
  };

  const sorted = (cats.data ?? []).slice().sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Catégories" description="Les catégories structurent la grille. Leur couleur sert de repère discret." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          {cats.loading && !cats.data ? (
            <div className="flex flex-col gap-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : sorted.length === 0 ? (
            <EmptyState icon={<IconTag size={22} />} title="Aucune catégorie">Créez la première avec le formulaire.</EmptyState>
          ) : (
            <Table>
              <thead><tr><Th className="w-16">Ordre</Th><Th>Catégorie</Th><Th className="hidden md:table-cell">Slug</Th><Th align="right">Défis</Th></tr></thead>
              <tbody>
                {sorted.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-2/50">
                    <Td className="font-mono text-fg-mute tabular-nums">{c.order_index}</Td>
                    <Td>
                      <div className="flex items-center gap-2 font-medium"><CategoryDot color={c.accent} /> {c.name}</div>
                      {c.description ? <div className="mt-0.5 text-xs text-fg-mute">{c.description}</div> : null}
                    </Td>
                    <Td className="hidden md:table-cell font-mono text-xs text-fg-dim">{c.slug}</Td>
                    <Td align="right" className="font-mono tabular-nums text-fg-dim">{challenges.data ? count(c.id) : "…"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {cats.error ? <div className="p-4"><Alert tone="danger">{cats.error}</Alert></div> : null}
        </Card>

        <Card className="self-start">
          <CardHeader title="Nouvelle catégorie" />
          <form onSubmit={submit} className="flex flex-col gap-4 p-5" noValidate>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            {ok ? <Alert tone="ok">{ok}</Alert> : null}
            <Field label="Nom" htmlFor="c-name">
              <Input id="c-name" value={form.name} maxLength={80}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value, slug: slugTouched ? f.slug : slugify(e.target.value) }))} />
            </Field>
            <Field label="Slug" htmlFor="c-slug" hint="Utilisé dans les URL (?cat=…).">
              <Input id="c-slug" value={form.slug} className="font-mono" maxLength={60}
                onChange={(e) => { setSlugTouched(true); setForm((f) => ({ ...f, slug: slugify(e.target.value) })); }} />
            </Field>
            <Field label="Description" htmlFor="c-desc">
              <Input id="c-desc" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Couleur" htmlFor="c-accent">
                <div className="flex items-center gap-2">
                  <input id="c-accent" type="color" value={form.accent} onChange={(e) => setForm((f) => ({ ...f, accent: e.target.value }))}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-line-strong bg-bg p-1" />
                  <span className="font-mono text-xs text-fg-mute">{form.accent}</span>
                </div>
              </Field>
              <Field label="Ordre" htmlFor="c-order">
                <Input id="c-order" type="number" min={1} value={form.order_index} onChange={(e) => setForm((f) => ({ ...f, order_index: Number(e.target.value) || 1 }))} />
              </Field>
            </div>
            <Button type="submit" variant="primary" loading={busy} disabled={!form.name.trim()}>Créer la catégorie</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
