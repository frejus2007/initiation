"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, Skeleton, Table, Td, Th } from "@/components/ui";
import { Toolbar } from "@/components/admin";
import { IconSend } from "@/components/icons";

export default function AdminSubmissionsPage() {
  useDocumentTitle("Soumissions — Administration");
  const subs = useAsync(() => api.admin.submissions(500));
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (subs.data ?? [])
      .filter((s) => !q || s.username.toLowerCase().includes(q) || s.challenge_title.toLowerCase().includes(q))
      .filter((s) => !result || (result === "ok" ? s.correct : !s.correct));
  }, [subs.data, query, result]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Soumissions"
        description="Les 500 dernières tentatives de flag, de la plus récente à la plus ancienne."
        actions={<Button size="sm" onClick={subs.reload} loading={subs.loading && !!subs.data}>Actualiser</Button>}
      />
      {subs.error ? <Alert tone="danger" className="mb-4">{subs.error}</Alert> : null}
      <Card className="overflow-hidden">
        <Toolbar search={query} onSearch={setQuery} placeholder="Joueur ou défi">
          <Select value={result} onChange={(e) => setResult(e.target.value)} className="col-span-2 w-full sm:w-48" aria-label="Résultat">
            <option value="">Tous les résultats</option>
            <option value="ok">Corrects</option>
            <option value="ko">Incorrects</option>
          </Select>
        </Toolbar>
        {subs.loading && !subs.data ? (
          <div className="flex flex-col gap-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<IconSend size={22} />} title="Aucune soumission" />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <thead>
                  <tr><Th>Date</Th><Th>Joueur</Th><Th>Défi</Th><Th>Flag soumis</Th><Th>Résultat</Th></tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-2/50">
                      <Td className="whitespace-nowrap text-fg-mute">{formatDateTime(s.submitted_at)}</Td>
                      <Td className="font-medium">{s.username}</Td>
                      <Td className="text-fg-dim">{s.challenge_title}</Td>
                      <Td><code className="block max-w-[260px] truncate font-mono text-xs text-fg-dim" title={s.submitted_flag}>{s.submitted_flag}</code></Td>
                      <Td>{s.correct ? <Badge tone="ok">Correct</Badge> : <Badge tone="danger">Incorrect</Badge>}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {rows.map((s) => (
                <li key={s.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">{s.username}</div>
                      <div className="text-sm text-fg-dim">{s.challenge_title}</div>
                    </div>
                    {s.correct ? <Badge tone="ok">Correct</Badge> : <Badge tone="danger">Incorrect</Badge>}
                  </div>
                  <code className="mt-2 block break-all rounded-md bg-zinc-950 px-2 py-1.5 font-mono text-xs text-fg-dim">{s.submitted_flag}</code>
                  <div className="mt-1.5 text-xs text-fg-mute">{formatDateTime(s.submitted_at)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
