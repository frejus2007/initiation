"use client";

/* ==========================================================================
   Tickets — espace administrateur.

   L'admin ne voit QUE les tickets qui lui sont assignés (la discussion est
   privée par admin). Filtres : tous / non lus / ouverts / fermés. Il répond
   dans le fil et c'est LUI SEUL qui ferme le ticket.
   ========================================================================== */

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useDocumentTitle } from "@/lib/hooks";
import type { Ticket, TicketDetail, TicketFilter } from "@/lib/types";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { IconSend } from "@/components/icons";
import { ChatComposer, ChatMessages } from "@/components/Chat";
import { cx } from "@/lib/format";

const FILTRES: { key: TicketFilter; label: string }[] = [
  { key: "unread", label: "Non lus" },
  { key: "open", label: "Ouverts" },
  { key: "closed", label: "Fermés" },
  { key: "all", label: "Tous" },
];

export default function AdminTicketsPage() {
  useDocumentTitle("Tickets — Administration");
  const [filtre, setFiltre] = useState<TicketFilter>("unread");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState<number | null>(null); // id du ticket affiché

  const recharger = useCallback(async () => {
    try {
      setTickets(await api.admin.tickets(filtre));
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Chargement impossible.");
    }
  }, [filtre]);

  useEffect(() => { recharger(); }, [recharger]);

  // Raffraîchit la liste quand une autre vue signale du nouveau (notification).
  useEffect(() => {
    const t = setInterval(() => { if (!ouvert) recharger(); }, 30000);
    return () => clearInterval(t);
  }, [ouvert, recharger]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Tickets de support"
        description="Discussions privées qui vous sont assignées. Vous seul pouvez fermer un ticket."
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTRES.map((f) => (
          <button key={f.key} type="button" onClick={() => { setFiltre(f.key); setOuvert(null); }}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-sm transition",
              filtre === f.key
                ? "border-brand/50 bg-brand/10 font-medium text-brand"
                : "border-line bg-surface text-fg-dim hover:text-fg",
            )}>
            {f.label}
          </button>
        ))}
      </div>

      {erreur ? <Alert tone="danger" className="mb-4">{erreur}</Alert> : null}

      {ouvert !== null ? (
        <FilAdmin
          ticketId={ouvert}
          auRetour={() => { setOuvert(null); recharger(); }}
          onFerme={() => { setOuvert(null); recharger(); }}
        />
      ) : (
        <ListeAdmin tickets={tickets} chargement={tickets === null} onOuvrir={setOuvert} />
      )}
    </div>
  );
}

/* ------------------------------- Liste -------------------------------- */

function ListeAdmin({ tickets, chargement, onOuvrir }: {
  tickets: Ticket[] | null; chargement: boolean; onOuvrir: (id: number) => void;
}) {
  if (chargement) {
    return <Card><div className="flex flex-col gap-2 p-4">
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
    </div></Card>;
  }
  if (!tickets?.length) {
    return <EmptyState icon={<IconSend size={22} />} title="Aucun ticket pour ce filtre" />;
  }

  return (
    <Card>
      <ul className="divide-y divide-line">
        {tickets.map((t) => (
          <li key={t.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono text-xs text-fg-mute">#{t.id}</span>
                <span className="font-medium text-fg">{t.challenge_title}</span>
                {t.status === "closed" ? (
                  <Badge tone="neutral">Fermé</Badge>
                ) : t.unread > 0 ? (
                  <Badge tone="danger">{t.unread} non lu{t.unread > 1 ? "s" : ""}</Badge>
                ) : (
                  <Badge tone="ok">À jour</Badge>
                )}
              </p>
              <p className="mt-0.5 truncate text-xs text-fg-mute">
                {t.player_username} · {t.last_message_excerpt || "—"} · {t.last_message_at ? formatDateTime(t.last_message_at) : ""}
              </p>
            </div>
            <Button size="sm" onClick={() => onOuvrir(t.id)}>Ouvrir</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* -------------------------------- Fil --------------------------------- */

function FilAdmin({ ticketId, auRetour, onFerme }: {
  ticketId: number; auRetour: () => void; onFerme: () => void;
}) {
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try { setDetail(await api.ticket(ticketId)); setErreur(null); }
    catch (e) { setErreur(e instanceof ApiError ? e.message : "Chargement impossible."); }
  }, [ticketId]);

  useEffect(() => { charger(); }, [charger]);
  // Rafraîchit le fil pour voir les nouveaux messages du joueur sans recharger.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden && !busy) charger(); }, 8000);
    return () => clearInterval(t);
  }, [charger, busy]);

  async function envoyer() {
    const contenu = message.trim();
    if (!contenu || busy || !detail) return;
    setBusy(true); setErreur(null);
    try {
      const m = await api.replyTicket(detail.id, contenu);
      setDetail({ ...detail, messages: [...detail.messages, m] });
      setMessage("");
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Envoi impossible.");
    } finally { setBusy(false); }
  }

  async function envoyerImage(file: File) {
    if (busy || !detail) return;
    setBusy(true); setErreur(null);
    try {
      const m = await api.attachTicketImage(detail.id, file, message.trim());
      setDetail({ ...detail, messages: [...detail.messages, m] });
      setMessage("");
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Envoi de l'image impossible.");
    } finally { setBusy(false); }
  }

  async function fermer() {
    if (!detail) return;
    if (!confirm(`Fermer le ticket #${detail.id} ?\n\nLe joueur ne pourra plus y écrire, et il en sera notifié.`)) return;
    setBusy(true);
    try {
      await api.admin.closeTicket(detail.id);
      onFerme();
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Fermeture impossible.");
    } finally { setBusy(false); }
  }

  if (!detail) {
    return erreur ? <Alert tone="danger">{erreur}</Alert>
      : <Card><Skeleton className="h-40" /></Card>;
  }

  const ferme = detail.status === "closed";

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-sm">
              <span className="font-mono text-xs text-fg-mute">#{detail.id}</span>{" "}
              <span className="font-semibold text-fg">{detail.challenge_title}</span>
              {" "}· joueur <span className="text-zinc-200">{detail.player_username}</span>
              {" "}· ouvert le {formatDateTime(detail.created_at)}
            </p>
            <p className="mt-1 text-xs text-fg-mute">
              {ferme ? `Fermé le ${detail.closed_at ? formatDateTime(detail.closed_at) : ""}`
                : "Discussion en cours"}
            </p>
          </div>
          <div className="flex gap-2">
            {!ferme ? (
              <Button variant="danger" size="sm" loading={busy} onClick={fermer}>Fermer le ticket</Button>
            ) : null}
            <Button size="sm" onClick={auRetour}>Retour à la liste</Button>
          </div>
        </div>

        <div className="mt-4">
          <ChatMessages ticketId={detail.id} messages={detail.messages} selfSide="admin" otherName={detail.player_username} />
        </div>

        {ferme ? (
          <p className="mt-4 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-mute">
            Ce ticket est fermé : le fil est en lecture seule.
          </p>
        ) : (
          <ChatComposer
            value={message} setValue={setMessage} onSend={envoyer} onImage={envoyerImage}
            busy={busy} error={erreur} placeholder="Votre réponse au joueur…"
          />
        )}
      </Card>
    </div>
  );
}