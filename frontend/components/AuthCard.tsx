/** Gabarit des pages connexion / inscription, repris du formulaire beninctf. */
export function AuthCard({ title, subtitle, children, footer }: {
  title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md py-6">
      <div className="mb-6 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-emblem.webp" alt="" width={48} height={48} className="h-12 w-12 object-contain drop-shadow-[0_0_18px_rgba(59,157,255,0.35)]" />
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle ? <p className="text-sm text-zinc-400">{subtitle}</p> : null}
        </div>
      </div>
      <div className="animate-fade-up rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 backdrop-blur-sm">
        {children}
        {footer ? <p className="mt-5 text-center text-sm text-zinc-400">{footer}</p> : null}
      </div>
    </div>
  );
}

/**
 * Destination après connexion : uniquement un chemin interne (« /… »), jamais
 * une URL externe ni « //hote » — sinon redirection ouverte.
 */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/defis/";
  if (raw.startsWith("/connexion") || raw.startsWith("/inscription")) return "/defis/";
  return raw;
}
