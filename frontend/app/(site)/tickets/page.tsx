"use client";

/* Espace tickets du joueur : liste de ses demandes d'aide et fil de discussion
   avec l'organisateur choisi. L'ouverture d'un ticket se fait depuis la fiche
   d'un défi (bouton « Besoin d'aide ? »). */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useDocumentTitle } from "@/lib/hooks";
import type { Ticket, TicketDetail } from "@/lib/types";
import { Alert, Badge, ButtonLink, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { IconArrowLeft, IconMessage } from "@/components/icons";
import { ChatComposer, ChatMessages } from "@/components/Chat";

export default function TicketsPage() {
  return <Suspense fallback={<Skeleton className="h-40 rounded-xl bg-zinc-900/60" />}><Guarded /></Suspense>;
}

function Guarded() {
  const user = useRequireAuth();
  return user ? <Tickets /> : <Skeleton className="h-40 rounded-xl bg-zinc-900/60" />;
}

function Tickets() {
  useDocumentTitle("Mes tickets");
  const params = useSearchParams();
  const openId = params.get("id") ? Number(params.get("id")) : null;
  return openId ? <Thread ticketId={openId} /> : <TicketList />;
}

/* -------------------------------- Liste ------------------------------- */

function TicketList() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setTickets(await api.myTickets()); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Chargement impossible."); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Mes tickets"
        description="Vos demandes d'aide auprès des organisateurs. Pour en ouvrir un, utilisez « Besoin d'aide ? » sur la fiche d'un défi."
      />
      {error ? <Alert tone="danger" className="mb-4">{error}</Alert> : null}
      {tickets === null ? (
        <Card><div className="flex flex-col gap-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div></Card>
      ) : tickets.length === 0 ? (
        <Card>
          <EmptyState icon={<IconMessage size={22} />} title="Aucun ticket" action={<ButtonLink href="/defis/" variant="primary">Voir les défis</ButtonLink>}>
            Bloqué sur un défi ? Ouvre un ticket depuis sa fiche pour poser ta question à un organisateur.
          </EmptyState>
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/tickets/?id=${t.id}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-surface-2/50">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-fg">{t.challenge_title}</span>
                      {t.status === "closed" ? <Badge tone="neutral">Fermé</Badge> : <Badge tone="ok">Ouvert</Badge>}
                      {t.unread > 0 ? <Badge tone="danger">{t.unread} nouveau{t.unread > 1 ? "x" : ""}</Badge> : null}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-fg-mute">
                      avec {t.organizer_display || t.admin_username} · {t.last_message_excerpt || "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-fg-mute">{t.last_message_at ? timeAgo(t.last_message_at) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/* -------------------------------- Fil --------------------------------- */

function Thread({ ticketId }: { ticketId: number }) {
  const router = useRouter();
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setDetail(await api.ticket(ticketId)); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Ticket introuvable."); }
  }, [ticketId]);

  useEffect(() => { load(); }, [load]);
  // Rafraîchit le fil pour voir les réponses de l'organisateur quasi en direct.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden && !busy) load(); }, 8000);
    return () => clearInterval(t);
  }, [load, busy]);

  const send = async () => {
    const content = message.trim();
    if (!content || busy || !detail) return;
    setBusy(true); setError(null);
    try {
      const m = await api.replyTicket(detail.id, content);
      setDetail({ ...detail, messages: [...detail.messages, m] });
      setMessage("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Envoi impossible.");
    } finally { setBusy(false); }
  };

  const sendImage = async (file: File) => {
    if (busy || !detail) return;
    setBusy(true); setError(null);
    try {
      const m = await api.attachTicketImage(detail.id, file, message.trim());
      setDetail({ ...detail, messages: [...detail.messages, m] });
      setMessage("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Envoi de l'image impossible.");
    } finally { setBusy(false); }
  };

  if (!detail) {
    return (
      <div className="mx-auto max-w-3xl">
        {error ? <Alert tone="danger">{error} <Link href="/tickets/" className="underline">Retour</Link></Alert> : <Card><Skeleton className="h-40" /></Card>}
      </div>
    );
  }

  const closed = detail.status === "closed";

  return (
    <div className="mx-auto max-w-3xl">
      <button onClick={() => router.push("/tickets/")} className="mb-5 inline-flex items-center gap-1.5 text-sm text-fg-mute hover:text-fg">
        <IconArrowLeft size={16} /> Mes tickets
      </button>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-sm">
              <Link href={`/defi/?slug=${detail.challenge_slug}`} className="font-semibold text-fg hover:text-brand">{detail.challenge_title}</Link>
              {" "}· avec <span className="text-zinc-200">{detail.organizer_display || detail.admin_username}</span>
            </p>
            <p className="mt-1 text-xs text-fg-mute">
              {closed ? `Fermé le ${detail.closed_at ? formatDateTime(detail.closed_at) : ""}` : "Discussion en cours"} · ouvert le {formatDateTime(detail.created_at)}
            </p>
          </div>
          {closed ? <Badge tone="neutral">Fermé</Badge> : <Badge tone="ok">Ouvert</Badge>}
        </div>

        <div className="mt-4">
          <ChatMessages ticketId={detail.id} messages={detail.messages} selfSide="player" otherName={detail.organizer_display || detail.admin_username} />
        </div>

        {closed ? (
          <p className="mt-4 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-mute">
            Ce ticket est fermé. Si tu as encore besoin d&apos;aide, ouvre un nouveau ticket depuis la fiche du défi.
          </p>
        ) : (
          <ChatComposer
            value={message} setValue={setMessage} onSend={send} onImage={sendImage}
            busy={busy} error={error} placeholder="Écris ton message à l'organisateur…"
          />
        )}
      </Card>
    </div>
  );
}
