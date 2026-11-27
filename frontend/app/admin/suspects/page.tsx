"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { useEffect } from "react";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton, Table, Td, Th } from "@/components/ui";
import { IconShield } from "@/components/icons";

export default function AdminSuspectsPage() {
  useDocumentTitle("Sécurité — Administration");
  const suspects = useAsync(() => api.admin.antibotSuspects());

  // Rafraîchissement automatique : les nouvelles tentatives apparaissent en
  // direct, sans recharger la page.
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) suspects.reload(); }, 12_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Sécurité · anti-triche"
        description="Joueurs dont des soumissions ont été bloquées car automatisées (agent/script). Mis à jour en direct."
        actions={<Button size="sm" onClick={suspects.reload} loading={suspects.loading && !!suspects.data}>Actualiser</Button>}
      />

      <Alert tone="info" className="mb-4">
        Une tentative bloquée = une action venue d&apos;un agent/script et non d&apos;un navigateur sur le site.
        Un total élevé est un fort indice de triche : vérifiez, puis bannissez le compte depuis{" "}
        <Link href="/admin/utilisateurs/" className="font-medium text-brand hover:text-brand-hover">Utilisateurs</Link> si besoin.
      </Alert>

      <Card className="overflow-hidden">
        {suspects.loading && !suspects.data ? (
          <div className="flex flex-col gap-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : suspects.error ? (
          <div className="p-4"><Alert tone="danger">{suspects.error}</Alert></div>
        ) : !suspects.data?.length ? (
          <EmptyState icon={<IconShield size={22} />} title="Aucune tentative suspecte">
            Aucune connexion ni soumission automatisée n&apos;a été bloquée. Tout est propre.
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Joueur</Th>
                <Th align="right">Tentatives bloquées</Th>
                <Th>Dernière</Th>
                <Th className="hidden md:table-cell">Dernier motif</Th>
                <Th align="right"><span className="sr-only">Action</span></Th>
              </tr>
            </thead>
            <tbody>
              {suspects.data.map((s) => (
                <tr key={s.actor} className="hover:bg-surface-2/50">
                  <Td className="font-medium">{s.actor}</Td>
                  <Td align="right">
                    <Badge tone={s.attempts >= 5 ? "danger" : s.attempts >= 2 ? "warn" : "neutral"}>{s.attempts}</Badge>
                  </Td>
                  <Td className="text-fg-mute whitespace-nowrap">{timeAgo(s.last_at)}</Td>
                  <Td className="hidden md:table-cell text-fg-dim">{s.last_message}</Td>
                  <Td align="right">
                    <Link href="/admin/utilisateurs/" className="text-sm font-medium text-brand hover:text-brand-hover">Gérer →</Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
