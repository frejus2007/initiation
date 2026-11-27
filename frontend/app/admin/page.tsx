"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import type { Settings } from "@/lib/types";
import { Alert, ButtonLink, Card, CardHeader, PageHeader, Skeleton, Stat, Switch } from "@/components/ui";
import { IconPlus } from "@/components/icons";

const TOGGLES: { key: keyof Pick<Settings, "challenges_open" | "registrations_open" | "scoreboard_public">; label: string; description: string }[] = [
  { key: "challenges_open", label: "Accès aux challenges", description: "Désactivé : les joueurs ne voient plus les challenges (écran de simulation de téléchargement). L'API bloque aussi les accès directs." },
  { key: "registrations_open", label: "Inscriptions ouvertes", description: "Le formulaire de création de compte est accessible." },
  { key: "scoreboard_public", label: "Classement public", description: "Désactivé : le classement est masqué aux joueurs (gel de fin d'épreuve)." },
];

export default function AdminDashboard() {
  useDocumentTitle("Administration");
  const stats = useAsync(() => api.admin.stats());
  const settings = useAsync(() => api.settings());
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (key: (typeof TOGGLES)[number]["key"], value: boolean) => {
    setSaving(key);
    setError(null);
    try {
      settings.setData(await api.admin.updateSettings({ [key]: value }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setSaving(null);
    }
  };

  const s = stats.data;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de la plateforme et réglages de l'épreuve."
        actions={<ButtonLink href="/admin/defis/edition/" variant="primary"><IconPlus size={16} /> Nouveau défi</ButtonLink>}
      />

      {stats.error ? <Alert tone="danger" className="mb-6">{stats.error}</Alert> : null}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s ? (
          <>
            <Stat label="Joueurs" value={s.users_total - s.admins_total} hint={`${s.users_active} comptes actifs · ${s.admins_total} admins`} />
            <Stat label="Défis publiés" value={`${s.challenges_active}/${s.challenges_total}`} hint={`${s.categories_total} catégories`} />
            <Stat label="Résolutions" value={s.solves_total} />
            <Stat label="Taux de réussite" value={`${s.success_rate} %`} hint={`${s.submissions_correct} bons flags / ${s.submissions_total} soumissions`} />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
        )}
      </div>

      <Card className="max-w-3xl">
        <CardHeader title="Réglages de l'épreuve" description="Appliqués immédiatement pour tous les joueurs." />
        <div className="divide-y divide-line px-5">
          {settings.data ? TOGGLES.map((t) => (
            <Switch
              key={t.key}
              label={t.label}
              description={t.description}
              checked={settings.data![t.key]}
              disabled={saving !== null}
              onChange={(v) => toggle(t.key, v)}
            />
          )) : <div className="py-4"><Skeleton className="h-24" /></div>}
        </div>
        {error || settings.error ? <div className="px-5 pb-4"><Alert tone="danger">{error || settings.error}</Alert></div> : null}
      </Card>
    </div>
  );
}
