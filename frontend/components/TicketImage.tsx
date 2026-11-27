"use client";

/* Affiche la pièce jointe image d'un message de ticket. L'image est privée :
   on la télécharge avec le jeton (en-tête Authorization) puis on la montre via
   une URL d'objet locale, qu'on libère au démontage. */

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function TicketImage({ ticketId, messageId, name }: {
  ticketId: number; messageId: number; name: string | null;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let vivant = true;
    let objet: string | null = null;
    api.ticketImageUrl(ticketId, messageId)
      .then((u) => { if (vivant) { objet = u; setUrl(u); } else URL.revokeObjectURL(u); })
      .catch(() => { if (vivant) setErreur(true); });
    return () => { vivant = false; if (objet) URL.revokeObjectURL(objet); };
  }, [ticketId, messageId]);

  if (erreur) return <p className="text-xs text-red-400">Image indisponible.</p>;
  if (!url) return <div className="h-32 w-48 animate-pulse rounded-md bg-zinc-800" />;

  return (
    <a href={url} target="_blank" rel="noreferrer" title="Ouvrir en grand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={name || "pièce jointe"} className="max-h-64 max-w-full rounded-md border border-line" />
    </a>
  );
}

/* Pièce jointe NON-image (PDF, Word, Markdown) : puce téléchargeable. Le fichier
   est privé → on le récupère avec le jeton puis on propose son téléchargement. */
function badge(name: string | null, mime: string | null): string {
  const ext = (name?.split(".").pop() || "").toUpperCase();
  if (ext && ext.length <= 4) return ext;
  if (mime?.includes("pdf")) return "PDF";
  if (mime?.includes("word") || mime?.includes("msword")) return "DOC";
  if (mime?.includes("markdown")) return "MD";
  return "FICHIER";
}

export function TicketFile({ ticketId, messageId, name, mime }: {
  ticketId: number; messageId: number; name: string | null; mime: string | null;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let vivant = true;
    let objet: string | null = null;
    api.ticketImageUrl(ticketId, messageId)
      .then((u) => { if (vivant) { objet = u; setUrl(u); } else URL.revokeObjectURL(u); })
      .catch(() => { if (vivant) setErreur(true); });
    return () => { vivant = false; if (objet) URL.revokeObjectURL(objet); };
  }, [ticketId, messageId]);

  const nom = name || "pièce jointe";
  if (erreur) return <p className="text-xs text-red-400">Pièce jointe indisponible.</p>;
  return (
    <a
      href={url ?? undefined}
      download={nom}
      target="_blank"
      rel="noreferrer"
      title={`Télécharger ${nom}`}
      className="inline-flex max-w-full items-center gap-2 rounded-md border border-line bg-surface-3 px-3 py-2 text-sm transition-colors hover:bg-surface-2"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-fg-mute">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
      </svg>
      <span className="truncate">{nom}</span>
      <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-fg-mute">
        {badge(name, mime)}
      </span>
      {!url ? <span className="shrink-0 text-xs text-fg-mute">…</span> : null}
    </a>
  );
}
