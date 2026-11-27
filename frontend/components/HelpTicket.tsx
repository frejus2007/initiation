"use client";

/* Carte « Besoin d'aide ? » sur la fiche d'un défi : le joueur choisit un
   organisateur et lui ouvre un ticket de support privé. */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Select } from "@/components/ui";
import { IconMessage } from "@/components/icons";

const CARD = "rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 backdrop-blur-sm";
const SECTION_TITLE = "mb-4 flex items-center gap-2 border-b border-zinc-800 pb-3 text-xs font-semibold uppercase tracking-[0.25em] text-zinc-400";

export function HelpTicket({ challengeId, organizerId, organizerName }: {
  challengeId: number; organizerId?: number | null; organizerName?: string | null;
}) {
  const { user } = useAuth();
  const router = useRouter();
  // Défi avec organisateur attitré : inutile de charger la liste des admins.
  const hasOrganizer = !!organizerId;
  const admins = useAsync(() => (hasOrganizer ? Promise.resolve([]) : api.ticketAdmins()));
  const [open, setOpen] = useState(false);
  const [adminId, setAdminId] = useState<number | "">("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Les organisateurs n'ouvrent pas de ticket : ils les reçoivent.
  if (!user || user.role === "admin") return null;

  const list = admins.data ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Avec un organisateur attitré, le serveur l'impose : on envoie null.
    const aid = hasOrganizer ? null : (typeof adminId === "number" ? adminId : (list[0]?.id ?? 0));
    if ((!hasOrganizer && !aid) || !content.trim()) return;
    setBusy(true); setError(null);
    try {
      const t = await api.openTicket(challengeId, aid, content.trim());
      router.push(`/tickets/?id=${t.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Ouverture impossible.");
      setBusy(false);
    }
  };

  return (
    <section className={CARD}>
      <h2 className={SECTION_TITLE}><IconMessage size={15} /> Besoin d&apos;aide ?</h2>
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-zinc-400">
            Bloqué ? Pose ta question en privé {hasOrganizer
              ? <>à <span className="font-medium text-zinc-200">{organizerName}</span>, l&apos;organisateur de ce défi.</>
              : "à un organisateur."}
          </p>
          <Button variant="brand" size="sm" onClick={() => setOpen(true)}>
            {hasOrganizer ? <>Ouvrir un ticket pour écrire à {organizerName}</> : "Ouvrir un ticket"}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {hasOrganizer ? (
            <p className="rounded-lg border border-brand-line bg-brand-soft px-3 py-2 text-sm text-zinc-200">
              Ta question sera envoyée à <span className="font-semibold text-brand">{organizerName}</span>, l&apos;organisateur de ce défi.
            </p>
          ) : (
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Organisateur</label>
              <Select
                value={adminId}
                onChange={(e) => setAdminId(e.target.value ? Number(e.target.value) : "")}
                disabled={admins.loading || list.length === 0}
              >
                {list.length === 0 ? <option value="">Aucun organisateur disponible</option> : null}
                {list.map((a) => <option key={a.id} value={a.id}>{a.username}</option>)}
              </Select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Ta question</label>
            <textarea
              rows={4} value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000}
              placeholder="Explique où tu bloques (sans coller le flag)…"
              className="w-full rounded-lg border border-line bg-black/30 px-3 py-2 text-sm text-fg outline-none focus:border-brand"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="brand" size="sm" loading={busy} disabled={!content.trim() || (!hasOrganizer && list.length === 0)}>Envoyer</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </form>
      )}
    </section>
  );
}
