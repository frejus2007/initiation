"use client";

/* Briques d'interface partagées. Tout le style vit ici : les pages ne
   composent que ces éléments, ce qui garde le site cohérent. */
import Link from "next/link";
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { cx } from "@/lib/format";
import { IconAlert, IconCheck, IconInfo } from "./icons";

/* -------------------------------- Bouton ------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "brand";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  // Comme beninctf : l'action principale est rouge, texte presque noir.
  primary: "bg-accent text-zinc-950 font-semibold border border-accent hover:bg-accent-hover hover:border-accent-hover",
  secondary: "bg-transparent text-fg border border-line-strong hover:border-brand/50 hover:text-brand-hover",
  ghost: "text-fg-dim hover:text-fg hover:bg-surface-2 border border-transparent",
  danger: "bg-danger-soft text-danger border border-danger/40 hover:bg-danger/20",
  // Action bleue (marque) — pour les tickets de support.
  brand: "bg-brand text-zinc-950 font-semibold border border-brand hover:bg-brand-hover hover:border-brand-hover",
};

const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-[15px] gap-2",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap select-none transition",
    "disabled:opacity-50 disabled:pointer-events-none",
    VARIANT[variant], SIZE[size], extra,
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading ? "Patientez…" : children}
    </button>
  );
}

export function ButtonLink({
  href, variant = "secondary", size = "md", className, children, ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return <Link href={href} className={buttonClass(variant, size, className)} {...rest}>{children}</Link>;
}

/* ------------------------------ Formulaires --------------------------- */

const fieldBase =
  "rounded-lg border border-line-strong bg-zinc-950 px-3 text-sm text-fg placeholder:text-fg-mute " +
  "hover:border-zinc-600 focus:border-accent focus:outline-none focus-visible:outline-none " +
  "disabled:opacity-60 transition";

/** Pleine largeur par défaut, sauf si l'appelant fixe déjà une largeur (w-…). */
const widthOr = (className?: string) => (/(^|\s)(sm:|md:|lg:)?w-/.test(className ?? "") ? "" : "w-full");

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cx(fieldBase, "h-10", widthOr(className), className)} {...rest} />;
  },
);

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(fieldBase, "py-2.5 leading-relaxed", widthOr(className), className)} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(fieldBase, "h-10 pr-8", widthOr(className), className)} {...rest}>{children}</select>;
}

export function Field({
  label, hint, children, className, htmlFor,
}: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm text-zinc-300">{label}</label>
      {children}
      {hint ? <p className="text-xs text-fg-mute leading-snug">{hint}</p> : null}
    </div>
  );
}

/** Champ mot de passe avec bouton afficher / masquer. */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-20" />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-fg-mute hover:text-fg"
        aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
      >
        {shown ? "Masquer" : "Afficher"}
      </button>
    </div>
  );
}

/** Interrupteur on/off (paramètres admin). */
export function Switch({
  checked, onChange, label, description, disabled,
}: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-fg cursor-pointer">{label}</label>
        {description ? <p className="text-xs text-fg-mute mt-0.5">{description}</p> : null}
      </div>
      <button
        id={id} type="button" role="switch" aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border",
          checked ? "bg-brand border-brand" : "bg-surface-3 border-line-strong",
          disabled && "opacity-50",
        )}
      >
        <span className={cx("inline-block h-4 w-4 rounded-full bg-white", checked ? "translate-x-6" : "translate-x-1")} />
      </button>
    </div>
  );
}

/* ------------------------------- Surfaces ----------------------------- */

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-xl border border-line bg-surface backdrop-blur-sm", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-fg-dim">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-fg-mute">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title, description, actions, eyebrow,
}: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-accent">{eyebrow}</div> : null}
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-fg-dim">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ------------------------------- Badges ------------------------------- */

type Tone = "neutral" | "brand" | "ok" | "danger" | "warn";

const TONE: Record<Tone, string> = {
  neutral: "bg-zinc-800 text-zinc-300 border-transparent",
  brand: "bg-brand-soft text-brand border-brand-line",
  ok: "bg-ok-soft text-ok border-ok/30",
  danger: "bg-danger-soft text-danger border-danger/30",
  warn: "bg-warn-soft text-warn border-warn/30",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TONE[tone], className)}>
      {children}
    </span>
  );
}

/** Pastille de couleur de catégorie (seul usage des couleurs d'accent). */
export function CategoryDot({ color }: { color: string }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

/* -------------------------------- Alertes ----------------------------- */

const ALERT: Record<"info" | "ok" | "danger" | "warn", { cls: string; Icon: typeof IconInfo }> = {
  info: { cls: "border-brand-line bg-brand-soft text-fg", Icon: IconInfo },
  ok: { cls: "border-ok/30 bg-ok-soft text-fg", Icon: IconCheck },
  danger: { cls: "border-red-500/30 bg-red-500/10 text-red-300", Icon: IconAlert },
  warn: { cls: "border-warn/30 bg-warn-soft text-fg", Icon: IconAlert },
};

const ALERT_ICON: Record<keyof typeof ALERT, string> = {
  info: "text-brand", ok: "text-ok", danger: "text-danger", warn: "text-warn",
};

export function Alert({ tone = "info", children, className }: { tone?: keyof typeof ALERT; children: React.ReactNode; className?: string }) {
  const { cls, Icon } = ALERT[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm", cls, className)}>
      <Icon size={17} className={cx("mt-0.5 shrink-0", ALERT_ICON[tone])} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ---------------------------- États de page --------------------------- */

export function EmptyState({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon ? <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl border border-line bg-surface-2 text-fg-mute">{icon}</div> : null}
      <h3 className="text-base font-semibold">{title}</h3>
      {children ? <p className="mt-1.5 max-w-md text-sm text-fg-mute">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("rounded-md bg-surface-2", className)} />;
}

export function Spinner({ label = "Chargement…" }: { label?: string }) {
  return <p className="py-16 text-center text-sm text-fg-mute">{label}</p>;
}

/* ------------------------------ Statistique --------------------------- */

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-xs font-medium uppercase tracking-wider text-fg-mute">{label}</div>
      <div className="mt-1.5 font-mono text-2xl font-bold text-fg tabular-nums">{value}</div>
      {hint ? <div className="mt-1 text-xs text-fg-mute">{hint}</div> : null}
    </Card>
  );
}

/* -------------------------------- Tableau ----------------------------- */

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cx("w-full border-collapse text-sm", className)}>{children}</table>
    </div>
  );
}

export function Th({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return (
    <th className={cx(
      "border-b border-line bg-zinc-900/80 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-400 whitespace-nowrap",
      align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left", className,
    )}>{children}</th>
  );
}

export function Td({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return (
    <td className={cx(
      "border-b border-line px-4 py-3 align-middle",
      align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left", className,
    )}>{children}</td>
  );
}

/* ------------------------- Boîte de confirmation ---------------------- */

/**
 * Remplace window.confirm : un <dialog> natif, accessible au clavier
 * (Échap pour fermer, focus piégé par le navigateur).
 */
export function ConfirmDialog({
  open, title, children, confirmLabel = "Confirmer", tone = "primary", onConfirm, onCancel, busy,
}: {
  open: boolean; title: string; children?: React.ReactNode; confirmLabel?: string;
  tone?: "primary" | "danger"; onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-xl border border-line-strong bg-zinc-950 p-0 text-fg backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="p-5">
        <h2 className="text-base font-semibold">{title}</h2>
        {children ? <div className="mt-2 text-sm text-fg-dim">{children}</div> : null}
      </div>
      <div className="flex justify-end gap-2 border-t border-line bg-surface-2/50 px-5 py-3">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Annuler</Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
      </div>
    </dialog>
  );
}
