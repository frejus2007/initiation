"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { DIFFICULTY_LABEL } from "@/lib/format";
import { type Flash, takeFlash } from "@/lib/flash";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import type { ChallengeAdmin } from "@/lib/types";
import {
  Alert, Badge, ButtonLink, Card, ConfirmDialog, EmptyState, PageHeader, Select, Skeleton, Table, Td, Th,
} from "@/components/ui";
import { ActionButton, ActionLink, Actions, Toolbar } from "@/components/admin";
import { IconEdit, IconEye, IconEyeOff, IconLayers, IconPlus, IconTrash } from "@/components/icons";

export default function AdminDefisPage() {
  useDocumentTitle("Défis — Administration");
  const list = useAsync(() => api.admin.challenges());
  const categories = useAsync(() => api.admin.categories());
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const [toDelete, setToDelete] = useState<ChallengeAdmin | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlashMsg] = useState<Flash | null>(null);

  // Message laissé par l'éditeur après un enregistrement.
  useEffect(() => { setFlashMsg(takeFlash()); }, []);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list.data ?? [])
      .filter((c) => !q || c.title.toLowerCase().includes(q) || c.slug.includes(q))
      .filter((c) => !cat || String(c.category_id) === cat)
      .filter((c) => !status || c.status === status)
      .sort((a, b) => a.category_name.localeCompare(b.category_name) || a.points - b.points);
  }, [list.data, query, cat, status]);

  const replace = (updated: ChallengeAdmin) =>
    list.setData((prev) => (prev ?? []).map((c) => (c.id === updated.id ? updated : c)));

  const toggleStatus = async (c: ChallengeAdmin) => {
    setBusy(c.id);
    setError(null);
    try {
      replace(await api.admin.updateChallenge(c.id, { status: c.status === "active" ? "hidden" : "active" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Modification impossible.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(toDelete.id);
    setError(null);
    try {
      await api.admin.deleteChallenge(toDelete.id);
      list.setData((prev) => (prev ?? []).filter((c) => c.id !== toDelete.id));
      setToDelete(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    } finally {
      setBusy(null);
    }
  };

  // Mêmes actions sur bureau (icônes) et mobile (icône + libellé).
  const rowActions = (c: ChallengeAdmin, compact: boolean) => (
    <>
      <ActionButton
        label={c.status === "active" ? "Masquer" : "Publier"} iconOnly={compact}
        icon={c.status === "active" ? <IconEyeOff size={16} /> : <IconEye size={16} />}
        onClick={() => toggleStatus(c)} disabled={busy === c.id}
      />
      <ActionLink label="Modifier" iconOnly={compact} icon={<IconEdit size={16} />} href={`/admin/defis/edition/?id=${c.id}`} />
      <ActionButton label="Supprimer" tone="danger" iconOnly={compact} icon={<IconTrash size={16} />} onClick={() => setToDelete(c)} disabled={busy === c.id} />
    </>
  );

  const total = list.data?.length ?? 0;
  const published = list.data?.filter((c) => c.status === "active").length ?? 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Défis"
        description={list.data ? `${total} défis · ${published} publiés · ${total - published} masqués` : "Gestion du catalogue de défis."}
        actions={<ButtonLink href="/admin/defis/edition/" variant="primary"><IconPlus size={16} /> Nouveau défi</ButtonLink>}
      />

      {flash ? <Alert tone={flash.tone} className="mb-4">{flash.text}</Alert> : null}
      {error || list.error ? <Alert tone="danger" className="mb-4">{error || list.error}</Alert> : null}

      <Card className="overflow-hidden">
        <Toolbar search={query} onSearch={setQuery} placeholder="Rechercher un défi">
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="w-full sm:w-48" aria-label="Catégorie">
            <option value="">Toutes catégories</option>
            {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full sm:w-40" aria-label="Statut">
            <option value="">Tous statuts</option>
            <option value="active">Publiés</option>
            <option value="hidden">Masqués</option>
          </Select>
        </Toolbar>

        {list.loading && !list.data ? (
          <div className="flex flex-col gap-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<IconLayers size={22} />}
            title={total ? "Aucun défi ne correspond" : "Aucun défi"}
            action={total ? undefined : <ButtonLink href="/admin/defis/edition/" variant="primary"><IconPlus size={16} /> Créer le premier défi</ButtonLink>}
          >
            {total ? "Modifiez la recherche ou les filtres." : "Créez un défi pour remplir la grille."}
          </EmptyState>
        ) : (
          <>
            {/* Bureau : tableau */}
            <div className="hidden md:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Défi</Th>
                    <Th>Catégorie</Th>
                    <Th align="right">Points</Th>
                    <Th className="hidden lg:table-cell">Difficulté</Th>
                    <Th>Statut</Th>
                    <Th align="right" className="hidden lg:table-cell">Résol.</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-2/50">
                      <Td>
                        <Link href={`/admin/defis/edition/?id=${c.id}`} className="font-medium hover:text-brand">{c.title}</Link>
                        <div className="mt-0.5 font-mono text-xs text-fg-mute">{details(c)}</div>
                      </Td>
                      <Td className="text-fg-dim">{c.category_name}</Td>
                      <Td align="right" className="font-mono tabular-nums">{c.points}</Td>
                      <Td className="hidden lg:table-cell text-fg-dim">{DIFFICULTY_LABEL[c.difficulty] ?? c.difficulty}</Td>
                      <Td>{c.status === "active" ? <Badge tone="ok">Publié</Badge> : <Badge>Masqué</Badge>}</Td>
                      <Td align="right" className="hidden lg:table-cell font-mono tabular-nums text-fg-dim">{c.solve_count}</Td>
                      <Td align="right">
                        <Actions className="justify-end">{rowActions(c, true)}</Actions>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            {/* Mobile : une carte par défi, actions toujours visibles */}
            <ul className="divide-y divide-line md:hidden">
              {rows.map((c) => (
                <li key={c.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/defis/edition/?id=${c.id}`} className="font-medium hover:text-brand">{c.title}</Link>
                      <p className="mt-0.5 text-xs text-fg-mute">{c.category_name} · {DIFFICULTY_LABEL[c.difficulty] ?? c.difficulty} · {c.solve_count} résol.</p>
                      <p className="mt-0.5 break-all font-mono text-xs text-fg-mute">{details(c)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="font-mono text-lg font-bold text-red-400">{c.points}</span>
                      {c.status === "active" ? <Badge tone="ok">Publié</Badge> : <Badge>Masqué</Badge>}
                    </div>
                  </div>
                  <Actions className="mt-3">{rowActions(c, false)}</Actions>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={!!toDelete}
        title={`Supprimer « ${toDelete?.title ?? ""} » ?`}
        confirmLabel="Supprimer"
        tone="danger"
        busy={busy === toDelete?.id}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      >
        Le défi disparaît de la grille et de l&apos;administration. Pour simplement le retirer du jeu, préférez « Masquer ».
      </ConfirmDialog>
    </div>
  );
}

function details(c: ChallengeAdmin): string {
  return [
    c.slug,
    c.hints.length ? `${c.hints.length} indice${c.hints.length > 1 ? "s" : ""}` : "",
    c.files.length ? `${c.files.length} fichier${c.files.length > 1 ? "s" : ""}` : "",
    c.target_type === "url" ? "URL" : "",
  ].filter(Boolean).join(" · ");
}
