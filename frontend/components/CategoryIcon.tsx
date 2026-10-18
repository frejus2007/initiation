/* Icônes de catégorie (trait 24×24, aucun emoji), reprises de beninctf.
   La couleur vient de la catégorie elle-même (champ `accent` en base). */

const PATHS: Record<string, React.ReactNode> = {
  web: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14.5 14.5 0 0 1 0 18 14.5 14.5 0 0 1 0-18" /></>,
  crypto: <><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  forensic: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4.2-4.2" /></>,
  reverse: <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>,
  linux: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3" /><path d="M13 15h4" /></>,
  reseau: <><rect x="9" y="2" width="6" height="6" rx="1" /><rect x="2" y="16" width="6" height="6" rx="1" /><rect x="16" y="16" width="6" height="6" rx="1" /><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" /><path d="M12 12V8" /></>,
  osint: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="2.6" /></>,
  pwn: <><path d="M12 2 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-4z" /><path d="m9 12 2 2 4-4" /></>,
  ia: <><rect x="5" y="7" width="14" height="12" rx="2" /><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6M2 13h3M19 13h3" /></>,
  misc: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
};

/** Rapproche un slug de catégorie (« cryptographie », « forensics », « network »…) d'une icône. */
function iconKey(slug: string): string {
  const s = slug.toLowerCase();
  if (s.startsWith("crypt")) return "crypto";
  if (s.startsWith("foren")) return "forensic";
  if (s.startsWith("rev")) return "reverse";
  if (s.startsWith("res") || s.startsWith("rés") || s.startsWith("net")) return "reseau";
  if (s === "ia" || s === "ai" || s.startsWith("intel")) return "ia";
  return PATHS[s] ? s : "misc";
}

export function CategoryIcon({ slug, className = "h-5 w-5" }: { slug: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {PATHS[iconKey(slug)]}
    </svg>
  );
}

/** Encadré coloré d'icône, teinté avec la couleur de la catégorie. */
export function CategoryBadgeIcon({ slug, color, size = "md" }: { slug: string; color: string; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-12 w-12 rounded-xl" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-lg";
  const icon = size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span
      className={`grid shrink-0 place-items-center border ${box}`}
      style={{ color, borderColor: `${color}66`, backgroundColor: `${color}1a` }}
    >
      <CategoryIcon slug={slug} className={icon} />
    </span>
  );
}

/* Barre de difficulté en segments, comme beninctf. */
const LEVEL: Record<string, number> = { easy: 1, medium: 2, hard: 3, insane: 4 };
const ON: Record<string, string> = { easy: "bg-sky-400", medium: "bg-amber-400", hard: "bg-red-400", insane: "bg-violet-400" };
const OFF: Record<string, string> = { easy: "bg-sky-400/15", medium: "bg-amber-400/15", hard: "bg-red-400/15", insane: "bg-violet-400/15" };

export function DifficultyBar({ difficulty, size = "sm" }: { difficulty: string; size?: "sm" | "md" }) {
  const level = LEVEL[difficulty] ?? 1;
  const seg = size === "md" ? "h-2 w-6" : "h-1.5 w-4";
  return (
    <div className="flex gap-1" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`rounded-full ${seg} ${i <= level ? ON[difficulty] ?? "bg-zinc-400" : OFF[difficulty] ?? "bg-zinc-400/15"}`} />
      ))}
    </div>
  );
}

/** Tampon « Résolu » incliné, posé sur la carte du défi. */
export function SolvedStamp({ className = "" }: { className?: string }) {
  return (
    <span className={`pointer-events-none inline-flex -rotate-6 items-center border-2 border-red-500/70 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.25em] text-red-400 backdrop-blur-sm ${className}`}>
      Résolu
    </span>
  );
}
