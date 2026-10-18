import Link from "next/link";

export function Footer() {
  return (
    <footer className="relative z-10 border-t border-zinc-900/80 bg-black/80 py-6 text-center text-sm text-zinc-500 backdrop-blur">
      <span className="text-gradient font-display font-semibold">PIGHACK</span> — Entraînement CTF · Pigier Bénin ·{" "}
      <Link href="/" className="ml-1 transition hover:text-red-400">Accueil</Link>
      {" · "}
      <Link href="/classement/" className="transition hover:text-red-400">Classement</Link>
      {" · "}
      <Link href="/regles/" className="transition hover:text-red-400">Règles</Link>
    </footer>
  );
}
