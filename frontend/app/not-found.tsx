import { Background } from "@/components/Background";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Background />
      <Header />
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <p className="font-mono text-6xl font-bold text-red-400 [text-shadow:0_0_34px_rgba(239,68,68,0.6)]">404</p>
        <h1 className="mt-4 text-2xl font-semibold">Page introuvable</h1>
        <p className="mt-2 max-w-sm text-fg-dim">Cette page n&apos;existe pas, ou plus. Le flag n&apos;est pas caché ici.</p>
        <div className="mt-6 flex gap-3">
          <ButtonLink href="/" variant="secondary">Accueil</ButtonLink>
          <ButtonLink href="/defis/" variant="primary">Voir les défis</ButtonLink>
        </div>
      </main>
      <Footer />
    </div>
  );
}
