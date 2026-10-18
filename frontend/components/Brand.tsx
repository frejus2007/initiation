import Link from "next/link";
import { cx } from "@/lib/format";

/** Emblème phénix + « PIG » bleu / « HACK » rouge, comme le header beninctf. */
export function Brand({ className, subtitle }: { className?: string; subtitle?: string }) {
  return (
    <Link href="/" className={cx("group flex shrink-0 items-center gap-2.5", className)} aria-label="PIGHACK — accueil">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-emblem.webp" alt="" width={40} height={40}
        className="h-9 w-9 object-contain transition group-hover:drop-shadow-[0_0_12px_rgba(59,157,255,0.6)]"
      />
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg font-bold tracking-wide">
          <span className="text-brand">PIG</span><span className="text-accent">HACK</span>
        </span>
        {subtitle ? <span className="mt-1 text-[11px] font-medium text-fg-mute">{subtitle}</span> : null}
      </span>
    </Link>
  );
}
