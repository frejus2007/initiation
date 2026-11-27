"use client";

/* Interface de discussion partagée (tickets joueur ET admin).
   Objectif : un rendu clair type messagerie — bulles douces, avatars,
   surfaces grises plutôt que du noir brut, composeur en pilule. */

import { useEffect, useRef } from "react";
import { cx, formatDateTime } from "@/lib/format";
import type { TicketMessage } from "@/lib/types";
import { TicketImage, TicketFile } from "@/components/TicketImage";
import { IconImage, IconSend } from "@/components/icons";

function initials(name: string): string {
  const parts = name.trim().split(/[\s_.-]+/).filter(Boolean);
  const take = (parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "");
  return take.toUpperCase();
}

function Avatar({ name, tone }: { name: string; tone: "brand" | "neutral" }) {
  return (
    <div
      className={cx(
        "grid h-8 w-8 shrink-0 select-none place-items-center rounded-full text-[11px] font-semibold",
        tone === "brand"
          ? "bg-brand-soft text-brand ring-1 ring-brand-line"
          : "bg-surface-3 text-fg-dim ring-1 ring-line-strong/60",
      )}
      title={name}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

/* ------------------------------ Messages ------------------------------- */

export function ChatMessages({ ticketId, messages, selfSide, otherName }: {
  ticketId: number;
  messages: TicketMessage[];
  selfSide: "admin" | "player";
  otherName: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const otherTone = selfSide === "player" ? "brand" : "neutral";

  return (
    <div
      ref={ref}
      className="flex max-h-[30rem] flex-col gap-4 overflow-y-auto rounded-2xl border border-line/70 bg-gradient-to-b from-surface-2/60 to-surface-2/20 p-4"
    >
      {messages.length === 0 ? (
        <p className="py-8 text-center text-sm text-fg-mute">Aucun message pour l&apos;instant.</p>
      ) : null}

      {messages.map((m) => {
        const mine = m.from_admin === (selfSide === "admin");
        return (
          <div key={m.id} className={cx("flex items-end gap-2", mine ? "flex-row-reverse" : "flex-row")}>
            {mine ? null : <Avatar name={otherName} tone={otherTone} />}

            <div className={cx("flex min-w-0 max-w-[82%] flex-col", mine ? "items-end" : "items-start")}>
              <div
                className={cx(
                  "space-y-2 px-3.5 py-2.5 text-sm shadow-sm",
                  mine
                    ? "rounded-2xl rounded-br-md bg-brand text-zinc-950"
                    : "rounded-2xl rounded-bl-md border border-line-strong/50 bg-surface-3 text-fg",
                )}
              >
                {m.has_image ? (
                  (m.image_mime ? m.image_mime.startsWith("image/") : true)
                    ? <TicketImage ticketId={ticketId} messageId={m.id} name={m.image_name} />
                    : <TicketFile ticketId={ticketId} messageId={m.id} name={m.image_name} mime={m.image_mime} />
                ) : null}
                {m.content ? <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p> : null}
              </div>
              <span className={cx("mt-1 px-1 text-[11px]", mine ? "text-fg-mute" : "text-fg-mute")}>
                {mine ? "Vous" : otherName} · {formatDateTime(m.created_at)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ Composeur ------------------------------ */

export function ChatComposer({ value, setValue, onSend, onImage, busy, error, placeholder }: {
  value: string;
  setValue: (v: string) => void;
  onSend: () => void;
  onImage: (file: File) => void;
  busy: boolean;
  error?: string | null;
  placeholder?: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const canSend = !!value.trim() && !busy;

  return (
    <div className="mt-3 space-y-1.5">
      {error ? <p className="px-1 text-sm text-danger">{error}</p> : null}
      <div className="flex items-end gap-1.5 rounded-2xl border border-line bg-surface-2 p-1.5 transition focus-within:border-brand/70">
        <input
          ref={fileRef} type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,application/pdf,.pdf,application/msword,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx,text/markdown,.md,.markdown"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ""; }}
        />
        <button
          type="button" onClick={() => fileRef.current?.click()} disabled={busy}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-fg-dim transition hover:bg-surface-3 hover:text-brand disabled:opacity-40"
          title="Joindre un fichier (image, PDF, Word, Markdown)" aria-label="Joindre un fichier"
        >
          <IconImage size={18} />
        </button>
        <textarea
          rows={1} value={value} onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder || "Écris ton message…"}
          className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm text-fg outline-none placeholder:text-fg-mute"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (canSend) onSend(); } }}
        />
        <button
          type="button" onClick={onSend} disabled={!canSend}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-zinc-950 transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
          title="Envoyer" aria-label="Envoyer"
        >
          <IconSend size={16} />
        </button>
      </div>
      <p className="px-1 text-[11px] text-fg-mute">Entrée pour envoyer · Maj + Entrée pour un retour à la ligne · 🖼️ image jusqu&apos;à 8 Mo</p>
    </div>
  );
}
