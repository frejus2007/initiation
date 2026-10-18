import path from "node:path";
import type { NextConfig } from "next";

// Export statique : `npm run build` produit `out/`, servi tel quel par le
// conteneur nginx du VPS (aucun serveur Node en production). Toutes les
// données sont chargées côté client depuis /api.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // Racine explicite : un package-lock.json traîne dans le dossier personnel.
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
