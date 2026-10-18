import type { Metadata } from "next";
import { ButtonLink, Card } from "@/components/ui";
import { IconLock } from "@/components/icons";

export const metadata: Metadata = { title: "Accès refusé", robots: { index: false } };

export default function AccesRefusePage() {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card className="flex flex-col items-center px-6 py-10 text-center">
        <span className="mb-5 grid h-14 w-14 place-items-center rounded-xl border border-danger/30 bg-danger-soft text-danger">
          <IconLock size={26} />
        </span>
        <h1 className="text-xl font-semibold">Accès refusé</h1>
        <p className="mt-2 max-w-sm text-sm text-fg-dim">
          Ce compte a été suspendu par les organisateurs et ne peut plus accéder à la plateforme.
          Si vous pensez qu&apos;il s&apos;agit d&apos;une erreur, contactez l&apos;équipe PIGHACK.
        </p>
        <ButtonLink href="/" variant="secondary" className="mt-6">Retour à l&apos;accueil</ButtonLink>
      </Card>
    </div>
  );
}
