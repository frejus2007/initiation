"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDocumentTitle } from "@/lib/hooks";
import { AuthCard, safeNext } from "@/components/AuthCard";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";

export default function ConnexionPage() {
  return <Suspense><Connexion /></Suspense>;
}

function Connexion() {
  useDocumentTitle("Connexion");
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("suite"));
  const { user, ready, login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Déjà connecté : inutile de rester ici.
  useEffect(() => { if (ready && user && !busy) router.replace(next); }, [ready, user, busy, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(identifier.trim(), password);
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError("Trop de tentatives échouées. Patientez quelques minutes avant de réessayer.");
      } else {
        setError(err instanceof Error ? err.message : "Connexion impossible.");
      }
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Connexion"
      subtitle="Connecte-toi pour accéder aux challenges PIGHACK."
      footer={<>Pas encore de compte ? <Link href="/inscription/" className="text-red-400 hover:underline">S&apos;inscrire</Link></>}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Nom d'utilisateur ou e-mail" htmlFor="identifier">
          <Input
            id="identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username" autoFocus required
          />
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <PasswordInput
            id="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" required
          />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={busy} disabled={!identifier.trim() || !password} className="mt-1 w-full">
          Se connecter
        </Button>
        <p className="text-center text-xs text-fg-mute">
          Mot de passe oublié ? Contacte un organisateur pour le réinitialiser.
        </p>
      </form>
    </AuthCard>
  );
}
