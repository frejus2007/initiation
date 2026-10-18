"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth, useRequireAuth } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import {
  Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, Field, PasswordInput, Skeleton, Stat, Table, Td, Th,
} from "@/components/ui";
import { IconDroplet, IconFlag } from "@/components/icons";

export default function ProfilPage() {
  useDocumentTitle("Mon profil");
  const verified = useRequireAuth();
  const { user } = useAuth();
  const stats = useAsync(() => (verified ? api.myStats() : new Promise<never>(() => {})), [verified?.id]);

  if (!verified || (stats.loading && !stats.data)) {
    return (
      <div className="animate-fade-up">
        <Skeleton className="h-9 w-56" />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      </div>
    );
  }

  const s = stats.data;
  const profile = user ?? verified;
  const rate = s && s.submissions_total ? Math.round((s.submissions_correct / s.submissions_total) * 100) : null;

  return (
    <div className="animate-fade-up">
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-xl bg-brand-soft text-lg font-semibold uppercase text-brand">
          {profile.username.slice(0, 2)}
        </span>
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {profile.username}
            {profile.role === "admin" ? <Badge tone="brand">Organisateur</Badge> : null}
          </h1>
          <p className="text-sm text-fg-mute">{profile.email} · inscrit le {formatDate(profile.created_at)}</p>
        </div>
      </div>

      {stats.error ? <Alert tone="danger" className="mb-6">{stats.error}</Alert> : null}

      {s ? (
        <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Score" value={s.points} hint={s.rank && s.points > 0 ? `Rang #${s.rank}` : "Pas encore classé"} />
          <Stat label="Défis résolus" value={`${s.solved_count}/${s.total_challenges}`} />
          <Stat label="Précision" value={rate === null ? "—" : `${rate} %`} hint={`${s.submissions_correct} bons flags sur ${s.submissions_total}`} />
          <Stat label="Indices" value={s.hints_unlocked} hint={s.hints_cost ? `${s.hints_cost} pts dépensés` : "Aucun point dépensé"} />
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="self-start overflow-hidden">
          <CardHeader title="Mes résolutions" />
          {s && s.solves.length ? (
            <Table>
              <thead>
                <tr><Th>Défi</Th><Th className="hidden sm:table-cell">Catégorie</Th><Th align="right">Points</Th><Th align="right" className="hidden md:table-cell">Date</Th></tr>
              </thead>
              <tbody>
                {s.solves.slice().sort((a, b) => b.solved_at.localeCompare(a.solved_at)).map((v) => (
                  <tr key={v.challenge_id} className="hover:bg-surface-2/50">
                    <Td>
                      <Link href={`/defi/?slug=${encodeURIComponent(v.slug)}`} className="font-medium hover:text-brand">{v.title}</Link>
                      {v.first_blood ? <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-danger"><IconDroplet size={12} /> 1er sang</span> : null}
                    </Td>
                    <Td className="hidden sm:table-cell text-fg-dim">{v.category}</Td>
                    <Td align="right" className="font-mono tabular-nums">{v.points}</Td>
                    <Td align="right" className="hidden md:table-cell text-fg-mute whitespace-nowrap">{formatDateTime(v.solved_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState icon={<IconFlag size={22} />} title="Aucune résolution pour l'instant" action={<ButtonLink href="/defis/" variant="primary">Voir les défis</ButtonLink>}>
              Votre premier flag vous attend.
            </EmptyState>
          )}
        </Card>

        <PasswordCard />
      </div>
    </div>
  );
}

function PasswordCard() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (form.next.length < 8) { setMessage({ tone: "danger", text: "Le nouveau mot de passe doit contenir au moins 8 caractères." }); return; }
    if (form.next !== form.confirm) { setMessage({ tone: "danger", text: "Les deux mots de passe ne correspondent pas." }); return; }
    setBusy(true);
    try {
      const r = await api.changePassword(form.current, form.next);
      setMessage({ tone: "ok", text: r.message || "Mot de passe mis à jour." });
      setForm({ current: "", next: "", confirm: "" });
    } catch (err) {
      setMessage({ tone: "danger", text: err instanceof Error ? err.message : "Modification impossible." });
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card className="self-start">
      <CardHeader title="Mot de passe" description="Changez votre mot de passe de connexion." />
      <form onSubmit={submit} className="flex flex-col gap-4 p-5" noValidate>
        {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
        <Field label="Mot de passe actuel" htmlFor="pwd-current">
          <PasswordInput id="pwd-current" value={form.current} onChange={set("current")} autoComplete="current-password" required />
        </Field>
        <Field label="Nouveau mot de passe" htmlFor="pwd-new" hint="8 caractères minimum.">
          <PasswordInput id="pwd-new" value={form.next} onChange={set("next")} autoComplete="new-password" required />
        </Field>
        <Field label="Confirmer" htmlFor="pwd-confirm">
          <PasswordInput id="pwd-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
        </Field>
        <Button type="submit" variant="primary" loading={busy} disabled={!form.current || !form.next || !form.confirm}>Mettre à jour</Button>
      </form>
    </Card>
  );
}
