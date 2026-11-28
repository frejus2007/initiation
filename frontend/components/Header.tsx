"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Brand } from "./Brand";
import { NotificationsBell } from "./Notifications";
import { IconClose, IconLogout, IconMenu, IconMessage, IconUser } from "./icons";

/* Header « HUD cyberpunk » : cadre flottant à bord dégradé bleu→rouge, fond
   immersif (scanlines animées + halos rouge/bleu) et accents d'angle. */

const LINKS = [
  { href: "/defis/", label: "Challenges" },
  { href: "/missions/", label: "Missions" },
  { href: "/classement/", label: "Classement" },
  { href: "/regles/", label: "Règles" },
];

function isActive(pathname: string, href: string) {
  return pathname.startsWith(href) || (href === "/defis/" && pathname.startsWith("/defi/"));
}

export function Header() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, ready, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);

  // Masquage au scroll : on cache le header quand on descend, on le remontre
  // quand on remonte (et toujours visible tout en haut de la page).
  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 80) setHidden(false);
        else if (y > last + 6) setHidden(true);   // on descend → masquer
        else if (y < last - 6) setHidden(false);  // on remonte → afficher
        last = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const signOut = () => { logout(); router.push("/connexion/"); };

  // Lien de navigation : soulignement rouge lumineux quand actif.
  const navLink = (href: string) => cx(
    "relative px-1 py-5 text-sm font-medium whitespace-nowrap transition",
    isActive(pathname, href)
      ? "text-white after:absolute after:bottom-3 after:left-0 after:right-0 after:h-[2px] after:rounded-full after:bg-gradient-to-r after:from-accent after:via-accent/80 after:to-transparent after:shadow-[0_0_10px_rgba(239,68,68,0.8)]"
      : "text-zinc-400 hover:text-white",
  );

  const ptsPill = (
    <span
      className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1 font-mono text-xs font-semibold tabular-nums text-red-300 shadow-[0_0_14px_-4px_rgba(239,68,68,0.7)]"
      title="Votre score"
    >
      {user?.points ?? 0} <span className="text-red-400/70">pts</span>
    </span>
  );

  return (
    <header
      className={cx(
        "sticky top-0 z-40 px-3 pt-3 transition-transform duration-300 ease-out will-change-transform",
        hidden && !open ? "-translate-y-[130%]" : "translate-y-0",
      )}
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
    >
      <div className="ph-hud relative w-full">
        <div className="ph-hud-bg">
          <span className="ph-glow ph-glow-blue" />
          <span className="ph-glow ph-glow-red" />
          <span className="ph-particles" />
          <span className="ph-hud-sweep" />
        </div>
        <span className="ph-corner tl" aria-hidden />
        <span className="ph-corner br" aria-hidden />

        <nav className="relative z-10 flex min-h-16 w-full items-center px-4 md:px-6" aria-label="Navigation principale">
          <Brand />

          {/* Liens (desktop) */}
          <div className="ml-6 hidden items-center gap-6 border-l border-white/10 pl-6 md:flex lg:ml-9 lg:gap-8 lg:pl-9">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={navLink(l.href)} aria-current={isActive(pathname, l.href) ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
            {user?.role === "admin" ? (
              <Link href="/admin/" className="px-1 py-5 text-sm font-medium whitespace-nowrap text-amber-300/80 transition hover:text-amber-300">
                Admin
              </Link>
            ) : null}
          </div>

          <div className="flex-1" />

          {/* Cloche : une seule instance, visible partout. */}
          {ready && user ? <NotificationsBell /> : null}

          {/* Cluster compte (desktop) */}
          <div className="ml-3 hidden items-center gap-3 md:flex">
            {!ready ? null : user ? (
              <>
                {ptsPill}
                <Link
                  href="/tickets/"
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition",
                    isActive(pathname, "/tickets/") ? "text-white" : "text-zinc-300 hover:text-white",
                  )}
                  title="Mes tickets d'aide"
                >
                  <IconMessage size={15} /> Tickets
                </Link>
                <Link href="/profil/" className="inline-flex items-center gap-1.5 text-sm text-zinc-300 transition hover:text-white" title="Mon compte">
                  <IconUser size={15} className="text-zinc-500" />
                  Compte <span className="text-zinc-500">({user.username})</span>
                </Link>
                <button
                  onClick={signOut}
                  className="grid h-9 w-9 place-items-center rounded-md text-zinc-400 transition hover:bg-white/5 hover:text-red-400"
                  title="Déconnexion" aria-label="Déconnexion"
                >
                  <IconLogout size={18} />
                </button>
              </>
            ) : (
              <>
                <Link href="/connexion/" className="px-2 py-2 text-sm text-zinc-300 transition hover:text-white">Connexion</Link>
                <Link
                  href="/inscription/"
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover hover:shadow-[0_10px_30px_-10px_rgba(239,68,68,0.7)]"
                >
                  S&apos;inscrire
                </Link>
              </>
            )}
          </div>

          {/* Cluster compact (mobile) : pts + hamburger */}
          <div className="ml-2 flex items-center gap-2 md:hidden">
            {ready && user ? ptsPill : null}
            <button
              className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/5 text-zinc-200"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open} aria-controls="menu-mobile"
              aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            >
              {open ? <IconClose size={20} /> : <IconMenu size={20} />}
            </button>
          </div>
        </nav>

        {/* Menu mobile, dans le même cadre */}
        {open ? (
          <div id="menu-mobile" className="relative z-10 border-t border-white/10 px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Navigation mobile">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className={cx("rounded-md px-2 py-2 text-sm", isActive(pathname, l.href) ? "bg-white/5 text-white" : "text-zinc-300")}>
                  {l.label}
                </Link>
              ))}
              {user ? <Link href="/tickets/" className="inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm text-zinc-300"><IconMessage size={15} /> Mes tickets</Link> : null}
              {user?.role === "admin" ? <Link href="/admin/" className="rounded-md px-2 py-2 text-sm text-amber-300/80">Admin</Link> : null}
            </nav>
            <div className="mt-3 border-t border-white/10 pt-3">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <Link href="/profil/" className="inline-flex min-w-0 items-center gap-1.5 text-sm">
                    <IconUser size={15} className="text-zinc-500" />
                    <span className="text-zinc-200">{user.username}</span>
                  </Link>
                  <button onClick={signOut} className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-400 hover:text-red-400">
                    <IconLogout size={16} /> Déconnexion
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/connexion/" className="rounded-lg border border-white/15 py-2 text-center text-sm text-zinc-200">Connexion</Link>
                  <Link href="/inscription/" className="rounded-lg bg-accent py-2 text-center text-sm font-semibold text-zinc-950">S&apos;inscrire</Link>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
