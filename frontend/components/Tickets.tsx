"use client";

/* ==========================================================================
   Tickets — panneau de support sur la page d'un défi (côté joueur).

   Le joueur voit ses tickets pour CE défi, en ouvre un nouveau en choisissant
   l'administrateur (l'auteur du défi) dans une liste déroulante — avec la
   consigne qui l'accompagne — et suit la discussion. Seul l'administrateur
   ferme un ticket : côté joueur, un ticket fermé est en lecture seule, et un
   nouveau ticket peut être ouvert si le besoin persiste.
   ========================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { AdminOption, Ticket, TicketDetail } from "@/lib/types";
import { Button, Card, Select, Textarea } from "@/components/ui";
import { IconBulb } from "@/components/icons";

const CARD = "rounded-xl border border-line bg-surface p-6 backdrop-blur-sm";
const SECTION_TITLE = "flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-300";

type Vue = { kind: "liste" } | { kind: "fil"; ticket: TicketDetail };

export function Tickets({ challengeId, challengeTitle }: { challengeId: number; challengeTitle: string }) {
  const [vue, setVue] = useState<Vue>({ kind: "liste" });
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(async () => {
    try {
      setTickets(await api.myTickets());
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Chargement impossible.");
    }
  }, []);

  useEffect(() => { recharger(); }, [recharger]);

  const mesTickets = (tickets ?? []).filter((t) => t.challenge_id === challengeId);
  const ouvertEnCours = mesTickets.some((t) => t.status === "open");

  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={SECTION_TITLE}><IconBulb size={15} /> Aide & tickets</h2>
        {vue.kind === "liste" && !ouvertEnCours ? (
          <Button size="sm" onClick={() => setVue({ kind: "fil", ticket: null as unknown as TicketDetail })}>
            Ouvrir un ticket
          </Button>
        ) : null}
      </div>

      {erreur ? <p className="mt-3 text-sm text-red-400">{erreur}</p> : null}

      {vue.kind === "liste" ? (
        <ListeTickets
          tickets={mesTickets}
          chargement={tickets === null}
          onOuvrir={(t) => setVue({ kind: "fil", ticket: t })}
        />
      ) : (
        <FilTicket
          ticket={vue.ticket}
          challengeId={challengeId}
          challengeTitle={challengeTitle}
          auRetour={() => { setVue({ kind: "liste" }); recharger(); }}
          peutRepondre={vue.ticket ? vue.ticket.status === "open" || vue.ticket.id === 0 : false}
        />
      )}
    </section>
  );
}

/* ------------------------------- Liste -------------------------------- */

function ListeTickets({ tickets, chargement, onOuvrir }: {
  tickets: Ticket[]; chargement: boolean; onOuvrir: (t: TicketDetail) => void;
}) {
  const [chargementDetail, setChargementDetail] = useState<number | null>(null);

  if (chargement) return <p className="mt-4 text-sm text-fg-mute">Chargement…</p>;

  if (!tickets.length) {
    return (
      <p className="mt-4 text-sm text-fg-mute">
        Aucun ticket pour ce défi. Bloqué&nbsp;? Écris à l'auteur du défi&nbsp;: il te répond ici, en privé.
      </p>
    );
  }

  return (
    <ul className="mt-4 divide-y divide-line">
      {tickets.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm text-zinc-200">
              Discussion avec <span className="text-zinc-100">{t.admin_username}</span>
              {t.status === "closed" ? (
                <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-fg-mute">Fermé</span>
              ) : t.unread > 0 ? (
                <span className="ml-2 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-semibold text-brand">
                  {t.unread} nouveau{t.unread > 1 ? "x" : ""}
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 truncate text-xs text-fg-mute">
              {t.last_message_excerpt || "—"}
            </p>
          </div>
          <Button size="sm" loading={chargementDetail === t.id}
            onClick={async () => {
              setChargementDetail(t.id);
              try { onOuvrir(await api.ticket(t.id)); }
              finally { setChargementDetail(null); }
            }}>
            Voir
          </Button>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------- Fil --------------------------------- */

function FilTicket({ ticket, challengeId, challengeTitle, auRetour, peutRepondre }: {
  ticket: TicketDetail | null;      // null = formulaire d'ouverture
  challengeId: number;
  challengeTitle: string;
  auRetour: () => void;
  peutRepondre: boolean;
}) {
  const [courant, setCourant] = useState<TicketDetail | null>(ticket);
  const [admins, setAdmins] = useState<AdminOption[] | null>(null);
  const [adminChoisi, setAdminChoisi] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const filRef = useRef<HTMLDivElement | null>(null);

  // Formulaire d'ouverture : charger la liste des administrateurs.
  useEffect(() => {
    if (courant) return;
    api.ticketAdmins().then((l) => {
      setAdmins(l);
      setAdminChoisi(l[0]?.id ?? null);
    }).catch(() => setAdmins([]));
  }, [courant]);

  // Rester en bas du fil à chaque nouveau message.
  useEffect(() => {
    filRef.current?.scrollTo({ top: filRef.current.scrollHeight });
  }, [courant?.messages.length]);

  async function envoyer() {
    const contenu = message.trim();
    if (!contenu || busy) return;
    setBusy(true); setErreur(null);
    try {
      if (courant) {
        const m = await api.replyTicket(courant.id, contenu);
        setCourant({ ...courant, messages: [...courant.messages, m] });
        setMessage("");
      } else {
        if (!adminChoisi) { setErreur("Choisissez l'auteur du défi dans la liste."); return; }
        const t = await api.openTicket(challengeId, adminChoisi, contenu);
        setCourant(t);
        setMessage("");
      }
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }

  /* ---- Ouverture : liste déroulante + consigne ---- */
  if (!courant) {
    return (
      <div className="mt-4 space-y-4">
        <div className="rounded-lg border border-brand/30 bg-brand/[0.06] p-3 text-sm text-zinc-300">
          <p className="font-medium text-brand">Ouvrir un ticket</p>
          <p className="mt-1 text-fg-mute">
            Choisis dans la liste <b>l'auteur du défi</b> à qui tu t'adresses :
            la discussion sera privée entre vous deux. Décris précisément ce que
            tu as déjà tenté — tu recevras la réponse ici.
          </p>
        </div>

        {admins === null ? (
          <p className="text-sm text-fg-mute">Chargement des administrateurs…</p>
        ) : !admins.length ? (
          <p className="text-sm text-fg-mute">Aucun administrateur disponible.</p>
        ) : (
          <label className="block">
            <span className="mb-1.5 block text-xs uppercase tracking-wider text-fg-mute">
              Auteur du défi — choisis dans la liste
            </span>
            <Select value={adminChoisi ?? ""} onChange={(e) => setAdminChoisi(Number(e.target.value))}>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>{a.username}</option>
              ))}
            </Select>
          </label>
        )}

        <label className="block">
          <span className="mb-1.5 block text-xs uppercase tracking-wider text-fg-mute">Ton message</span>
          <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
            placeholder="Ce que tu as compris, ce que tu as tenté, où tu bloques…" />
        </label>

        {erreur ? <p className="text-sm text-red-400">{erreur}</p> : null}

        <div className="flex gap-2">
          <Button variant="primary" loading={busy} onClick={envoyer} disabled={!admins?.length}>Envoyer</Button>
          <Button onClick={auRetour}>Annuler</Button>
        </div>
      </div>
    );
  }

  /* ---- Fil de discussion ---- */
  const ferme = courant.status === "closed";

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-fg-mute">
          Avec <span className="text-zinc-200">{courant.admin_username}</span> · défi «&nbsp;{challengeTitle}&nbsp;»
          {ferme ? (
            <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-fg-mute">
              Fermé
            </span>
          ) : null}
        </p>
        <Button size="sm" onClick={auRetour}>Retour aux tickets</Button>
      </div>

      <div ref={filRef} className="max-h-80 space-y-3 overflow-y-auto rounded-lg border border-line bg-black/30 p-3">
        {courant.messages.map((m) => (
          <div key={m.id} className={m.from_admin ? "flex flex-col items-start" : "flex flex-col items-end"}>
            <div className={
              m.from_admin
                ? "max-w-[85%] rounded-lg rounded-bl-sm border border-line bg-surface px-3 py-2"
                : "max-w-[85%] rounded-lg rounded-br-sm bg-brand/15 px-3 py-2"
            }>
              <p className="whitespace-pre-wrap break-words text-sm text-zinc-100">{m.content}</p>
            </div>
            <p className="mt-1 px-1 text-[10px] text-fg-mute">
              {m.from_admin ? courant.admin_username : "vous"} · {formatDateTime(m.created_at)}
            </p>
          </div>
        ))}
      </div>

      {ferme ? (
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg-mute">
          Ticket fermé par l'administrateur. Si le problème persiste, ouvre un nouveau ticket.
        </p>
      ) : (
        <>
          <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)}
            placeholder="Ta réponse…" onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) envoyer();
            }} />
          {erreur ? <p className="text-sm text-red-400">{erreur}</p> : null}
          <Button variant="primary" loading={busy} onClick={envoyer}>Envoyer</Button>
        </>
      )}
    </div>
  );
}