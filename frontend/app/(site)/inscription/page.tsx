"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import { AuthCard } from "@/components/AuthCard";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";

const USERNAME_RE = /^[\p{L}\p{N}_-]{3,50}$/u; // même règle que RegisterIn (schemas.py)

export default function InscriptionPage() {
  useDocumentTitle("Créer un compte");
  const router = useRouter();
  const { user, ready, register } = useAuth();
  const settings = useAsync(() => api.settings());
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && user && !busy) router.replace("/defis/"); }, [ready, user, busy, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const closed = settings.data && !settings.data.registrations_open;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const username = form.username.trim();
    if (!USERNAME_RE.test(username)) {
      setError("Le pseudo doit faire 3 à 50 caractères : lettres, chiffres, « _ » ou « - ».");
      return;
    }
    if (form.password.length < 8) { setError("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (form.password !== form.confirm) { setError("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    try {
      await register(username, form.email.trim(), form.password);
      router.replace("/defis/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inscription impossible.");
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Créer un compte"
      subtitle="Rejoins la course CTF de Pigier Bénin."
      footer={<>Déjà inscrit ? <Link href="/connexion/" className="text-red-400 hover:underline">Se connecter</Link></>}
    >
      {closed ? (
        <Alert tone="warn">Les inscriptions sont fermées pour le moment. Reviens plus tard ou contacte un organisateur.</Alert>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="Pseudo" htmlFor="username" hint="3 à 50 caractères. Visible par tous.">
            <Input id="username" value={form.username} onChange={set("username")} autoComplete="username" autoFocus required maxLength={50} />
          </Field>
          <Field label="Adresse e-mail" htmlFor="email" hint="Jamais affichée publiquement.">
            <Input id="email" type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
          </Field>
          <Field label="Mot de passe" htmlFor="password" hint="8 caractères minimum.">
            <PasswordInput id="password" value={form.password} onChange={set("password")} autoComplete="new-password" required minLength={8} />
          </Field>
          <Field label="Confirmer le mot de passe" htmlFor="confirm">
            <PasswordInput id="confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
          </Field>
          <Button
            type="submit" variant="primary" size="lg" loading={busy} className="mt-1 w-full"
            disabled={!form.username || !form.email || !form.password || !form.confirm}
          >
            Créer mon compte
          </Button>
          <p className="text-center text-xs text-fg-mute">
            En t&apos;inscrivant, tu acceptes les <Link href="/regles/" className="text-zinc-300 underline underline-offset-2 hover:text-red-400">règles de la course</Link>.
          </p>
        </form>
      )}
    </AuthCard>
  );
}
