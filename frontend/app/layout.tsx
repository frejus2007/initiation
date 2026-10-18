import type { Metadata, Viewport } from "next";
import { Chakra_Petch, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

// Polices auto-hébergées par next/font : aucun appel à Google à l'exécution.
// Typographie reprise de beninctf : titres anguleux, texte moderne, mono pour les flags.
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-chakra", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://pighack.duckdns.org"),
  title: { default: "PIGHACK — Entraînement CTF", template: "%s · PIGHACK" },
  description:
    "PIGHACK, la plateforme d'entraînement CTF de Pigier Bénin : défis Web, Crypto, Reverse, PWN, OSINT et plus, indices et classement.",
  icons: { icon: "/favicon.ico", apple: "/apple-touch-icon.png" },
  openGraph: {
    title: "PIGHACK — Entraînement CTF",
    description: "Défis de cybersécurité par catégorie, indices et classement.",
    images: ["/og.jpg"],
    locale: "fr_FR",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${chakra.variable} ${grotesk.variable} ${mono.variable}`}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
