"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Skeleton, Textarea } from "@/components/ui";
import { IconSend } from "@/components/icons";

export default function AdminNotificationsPage() {
  useDocumentTitle("Notifications — Administration");
  const sent = useAsync(() => api.admin.sentNotifications(30));
  const [form, setForm] = useState({ title: "", message: "", link: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await api.admin.sendNotification({ title: form.title.trim(), message: form.message.trim(), link: form.link.trim() });
      setResult({ tone: "ok", text: `Annonce envoyée à ${r.recipients} joueur(s).` });
      setForm({ title: "", message: "", link: "" });
      sent.reload();
    } catch (err) {
      setResult({ tone: "danger", text: err instanceof Error ? err.message : "Envoi impossible." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Notifications" description="Diffusez une annonce à tous les joueurs. Elle apparaît dans leur cloche et en toast." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="self-start overflow-hidden">
          <CardHeader title="Historique des annonces" description={sent.data ? `${sent.data.length} annonce(s) envoyée(s)` : undefined} />
          {sent.loading && !sent.data ? (
            <div className="flex flex-col gap-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : !sent.data?.length ? (
            <EmptyState icon={<IconSend size={22} />} title="Aucune annonce envoyée" >Composez votre première annonce à droite.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {sent.data.map((n, i) => (
                <li key={i} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">{n.title}</p>
                    <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{n.recipients} dest.</span>
                  </div>
                  {n.message ? <p className="mt-1 text-sm text-fg-dim">{n.message}</p> : null}
                  <p className="mt-1 text-xs text-fg-mute">{formatDateTime(n.created_at)}{n.link ? ` · ${n.link}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="self-start">
          <CardHeader title="Nouvelle annonce" />
          <form onSubmit={submit} className="flex flex-col gap-4 p-5" noValidate>
            {result ? <Alert tone={result.tone}>{result.text}</Alert> : null}
            <Field label="Titre" htmlFor="n-title">
              <Input id="n-title" value={form.title} onChange={set("title")} maxLength={150} placeholder="Ex : Nouveau défi publié !" required />
            </Field>
            <Field label="Message" htmlFor="n-msg" hint="Optionnel. Affiché sous le titre.">
              <Textarea id="n-msg" rows={4} value={form.message} onChange={set("message")} maxLength={2000} placeholder="Détails de l'annonce…" />
            </Field>
            <Field label="Lien" htmlFor="n-link" hint="Optionnel. Ex : /defis/ ou /classement/ — ouvert au clic sur la notification.">
              <Input id="n-link" value={form.link} onChange={set("link")} maxLength={255} placeholder="/defis/" />
            </Field>
            <Button type="submit" variant="primary" loading={busy} disabled={!form.title.trim()}>
              <IconSend size={15} /> Envoyer à tous les joueurs
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
