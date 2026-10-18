"use client";

/* Briques partagées par les pages d'administration : barre de filtres
   responsive et boutons d'action bien espacés et lisibles au doigt. */
import Link from "next/link";
import { cx } from "@/lib/format";
import { Input } from "./ui";
import { IconSearch } from "./icons";

/**
 * Barre de recherche + filtres. Mobile : recherche en pleine largeur, filtres
 * côte à côte en dessous. Bureau : tout sur une ligne.
 */
export function Toolbar({ search, onSearch, placeholder, children }: {
  search: string; onSearch: (v: string) => void; placeholder: string; children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
      <div className="relative min-w-0 flex-1">
        <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-mute" />
        <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
      </div>
      {children ? <div className="grid grid-cols-2 gap-3 sm:flex sm:shrink-0">{children}</div> : null}
    </div>
  );
}

type Tone = "neutral" | "danger" | "brand";

const TONE: Record<Tone, string> = {
  neutral: "border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:bg-zinc-800/60 hover:text-white",
  danger: "border-red-500/40 text-red-400 hover:border-red-500/70 hover:bg-red-500/10",
  brand: "border-brand/40 text-brand hover:border-brand/70 hover:bg-brand/10",
};

const actionBase =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3 text-[13px] font-medium whitespace-nowrap transition " +
  "disabled:pointer-events-none disabled:opacity-40";

/** Bouton d'action d'une ligne (avec ou sans libellé). */
export function ActionButton({ label, icon, onClick, tone = "neutral", disabled, title, iconOnly }: {
  label: string; icon?: React.ReactNode; onClick: () => void; tone?: Tone; disabled?: boolean; title?: string; iconOnly?: boolean;
}) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} title={title ?? label} aria-label={label}
      className={cx(actionBase, TONE[tone], iconOnly && "w-9 px-0")}
    >
      {icon}
      {iconOnly ? null : <span>{label}</span>}
    </button>
  );
}

export function ActionLink({ label, icon, href, iconOnly }: { label: string; icon?: React.ReactNode; href: string; iconOnly?: boolean }) {
  return (
    <Link href={href} title={label} aria-label={label} className={cx(actionBase, TONE.neutral, iconOnly && "w-9 px-0")}>
      {icon}
      {iconOnly ? null : <span>{label}</span>}
    </Link>
  );
}

/** Groupe de boutons d'action : espacement régulier, retour à la ligne si besoin. */
export function Actions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}
