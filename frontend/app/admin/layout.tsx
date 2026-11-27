"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRequireAuth, useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Brand } from "@/components/Brand";
import {
  IconArrowLeft, IconBell, IconGrid, IconLayers, IconList, IconLogout, IconMessage, IconSend, IconShield, IconTag, IconUsers,
} from "@/components/icons";

const NAV = [
  { href: "/admin/", label: "Tableau de bord", Icon: IconGrid, exact: true },
  { href: "/admin/defis/", label: "Défis", Icon: IconLayers },
  { href: "/admin/categories/", label: "Catégories", Icon: IconTag },
  { href: "/admin/utilisateurs/", label: "Utilisateurs", Icon: IconUsers },
  { href: "/admin/notifications/", label: "Notifications", Icon: IconBell },
  { href: "/admin/tickets/", label: "Tickets", Icon: IconMessage },
  { href: "/admin/soumissions/", label: "Soumissions", Icon: IconSend },
  { href: "/admin/suspects/", label: "Sécurité", Icon: IconShield },
  { href: "/admin/journal/", label: "Journal", Icon: IconList },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const verified = useRequireAuth({ admin: true });
  const { logout } = useAuth();
  const pathname = usePathname() || "/admin/";
  const router = useRouter();

  const active = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  if (!verified) {
    return <p className="py-24 text-center text-sm text-fg-mute">Vérification des droits…</p>;
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Barre latérale (desktop) */}
      <aside className="hidden lg:flex sticky top-0 h-screen flex-col border-r border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <Brand subtitle="Administration" />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 p-3" aria-label="Administration">
          {NAV.map(({ href, label, Icon, exact }) => (
            <Link
              key={href} href={href}
              aria-current={active(href, exact) ? "page" : undefined}
              className={cx(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium",
                active(href, exact) ? "bg-brand-soft text-fg" : "text-fg-dim hover:bg-surface-2 hover:text-fg",
              )}
            >
              <Icon size={17} className={active(href, exact) ? "text-brand" : ""} /> {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2.5 px-2 py-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-brand-soft text-xs font-semibold uppercase text-brand">
              {verified.username.slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{verified.username}</div>
              <div className="text-xs text-fg-mute">Organisateur</div>
            </div>
            <button
              onClick={() => { logout(); router.push("/"); }}
              className="grid h-8 w-8 place-items-center rounded-md text-fg-mute hover:bg-surface-2 hover:text-fg"
              title="Déconnexion" aria-label="Déconnexion"
            >
              <IconLogout size={16} />
            </button>
          </div>
          {/* Lien classique (rechargement complet) et non <Link> : sortir de
              l'admin ne doit jamais dépendre du code JS déjà chargé, qui peut
              être périmé si un déploiement a eu lieu entre-temps. */}
          <a href="/" className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-fg-mute hover:bg-surface-2 hover:text-fg">
            <IconArrowLeft size={16} /> Retour au site
          </a>
        </div>
      </aside>

      {/* Barre supérieure + onglets (mobile / tablette) */}
      <div className="lg:hidden border-b border-line bg-surface">
        <div className="flex items-center justify-between px-4 py-3">
          <Brand subtitle="Administration" />
          <a href="/" className="text-sm text-fg-mute hover:text-fg">Retour au site</a>
        </div>
        <nav className="flex gap-2 overflow-x-auto px-3 pb-3" aria-label="Administration">
          {NAV.map(({ href, label, exact }) => (
            <Link
              key={href} href={href}
              className={cx(
                "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium",
                active(href, exact) ? "bg-brand-soft text-fg" : "text-fg-dim hover:bg-surface-2",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <main className="min-w-0 px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
