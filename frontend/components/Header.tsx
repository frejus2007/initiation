"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Brand } from "./Brand";
import { IconClose, IconLogout, IconMenu } from "./icons";

/* Liens principaux, dans l'esprit du header beninctf. */
const LINKS = [
  { href: "/defis/", label: "Challenges" },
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

  useEffect(() => { setOpen(false); }, [pathname]);

  const signOut = () => { logout(); router.push("/connexion/"); };

  const linkClass = (href: string) => cx(
    "rounded-md px-3 py-2 text-sm whitespace-nowrap transition",
    isActive(pathname, href) ? "bg-zinc-900 text-brand" : "text-zinc-300 hover:bg-zinc-900/80 hover:text-white",
  );

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-black/85 backdrop-blur-md">
      {/* Liseré lumineux sous la barre */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/40 to-transparent" />
      <nav className="flex min-h-16 w-full items-center px-4 md:px-6" aria-label="Navigation principale">
        <Brand />

        {/* Liens, séparés du logo par un trait vertical */}
        <div className="ml-5 hidden items-center gap-2 border-l border-zinc-800 pl-5 md:flex lg:ml-10 lg:pl-8">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href)} aria-current={isActive(pathname, l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          {user?.role === "admin" ? (
            <Link
              href="/admin/"
              className="rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap text-amber-300/80 transition hover:bg-zinc-900/80 hover:text-amber-300"
            >
              Admin
            </Link>
          ) : null}
        </div>

        <div className="flex-1" />

        {/* Zone compte */}
        <div className="hidden items-center gap-3 md:flex">
          {!ready ? null : user ? (
            <>
              <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 font-mono text-xs font-semibold text-red-400 tabular-nums" title="Votre score">
                {user.points} pts
              </span>
              <Link href="/profil/" className={linkClass("/profil/")}>
                Compte <span className="text-zinc-500">({user.username})</span>
              </Link>
              <button
                onClick={signOut}
                className="grid h-9 w-9 place-items-center rounded-md text-zinc-400 transition hover:bg-zinc-900 hover:text-red-400"
                title="Déconnexion" aria-label="Déconnexion"
              >
                <IconLogout size={18} />
              </button>
            </>
          ) : (
            <>
              <Link href="/connexion/" className={linkClass("/connexion/")}>Connexion</Link>
              <Link
                href="/inscription/"
                className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-accent-hover hover:shadow-[0_10px_30px_-10px_rgba(239,68,68,0.7)]"
              >
                S&apos;inscrire
              </Link>
            </>
          )}
        </div>

        <button
          className="grid h-10 w-10 place-items-center rounded-lg border border-zinc-800 text-zinc-300 md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open} aria-controls="menu-mobile"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        >
          {open ? <IconClose size={20} /> : <IconMenu size={20} />}
        </button>
      </nav>

      {open ? (
        <div id="menu-mobile" className="border-t border-zinc-800 bg-black/95 md:hidden">
          <nav className="flex flex-col gap-1 px-4 py-3" aria-label="Navigation mobile">
            {LINKS.map((l) => <Link key={l.href} href={l.href} className={linkClass(l.href)}>{l.label}</Link>)}
            {user?.role === "admin" ? <Link href="/admin/" className="rounded-md px-3 py-2 text-sm text-amber-300/80">Admin</Link> : null}
          </nav>
          <div className="border-t border-zinc-800 px-4 py-3">
            {user ? (
              <div className="flex items-center justify-between gap-3">
                <Link href="/profil/" className="min-w-0 text-sm">
                  <span className="text-zinc-200">{user.username}</span>{" "}
                  <span className="font-mono text-xs text-red-400">{user.points} pts</span>
                </Link>
                <button onClick={signOut} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-400 hover:text-red-400">
                  <IconLogout size={16} /> Déconnexion
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link href="/connexion/" className="rounded-lg border border-zinc-700 py-2 text-center text-sm text-zinc-200">Connexion</Link>
                <Link href="/inscription/" className="rounded-lg bg-accent py-2 text-center text-sm font-semibold text-zinc-950">S&apos;inscrire</Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
