"use client";

import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { IconList } from "@/components/icons";

const LEVEL_TONE: Record<string, "neutral" | "brand" | "warn" | "danger" | "ok"> = {
  info: "brand", warning: "warn", warn: "warn", error: "danger", success: "ok",
};

export default function AdminJournalPage() {
  useDocumentTitle("Journal — Administration");
  const logs = useAsync(() => api.admin.logs(300));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Journal"
        description="Actions d'administration et événements notables (300 derniers)."
        actions={<Button size="sm" onClick={logs.reload} loading={logs.loading && !!logs.data}>Actualiser</Button>}
      />
      {logs.error ? <Alert tone="danger" className="mb-4">{logs.error}</Alert> : null}
      <Card>
        {logs.loading && !logs.data ? (
          <div className="flex flex-col gap-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : !logs.data?.length ? (
          <EmptyState icon={<IconList size={22} />} title="Journal vide" />
        ) : (
          <ul className="divide-y divide-line">
            {logs.data.map((l) => (
              <li key={l.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-start sm:gap-4">
                <span className="w-32 shrink-0 text-xs text-fg-mute sm:pt-0.5">{formatDateTime(l.created_at)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-fg">{l.message}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-mute">
                    <Badge tone={LEVEL_TONE[l.level] ?? "neutral"}>{l.level}</Badge>
                    <span>{l.source}</span>
                    {l.actor ? <span>· par <span className="text-fg-dim">{l.actor}</span></span> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
