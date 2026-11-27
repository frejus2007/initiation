"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, timeAgo } from "@/lib/format";
import { useAsync, useDocumentTitle } from "@/lib/hooks";
import type { User } from "@/lib/types";
import {
  Alert, Badge, Card, ConfirmDialog, EmptyState, Field, Input, PageHeader, PasswordInput, Select, Skeleton, Table, Td, Th,
} from "@/components/ui";
import { ActionButton, Actions, Toolbar } from "@/components/admin";
import { IconUsers } from "@/components/icons";

type Action =
  | { kind: "role"; user: User; role: User["role"] }
  | { kind: "status"; user: User; status: User["status"] }
  | { kind: "password"; user: User }
  | { kind: "points"; user: User }
  | { kind: "addpoints"; user: User }
  | { kind: "username"; user: User };

export default function AdminUsersPage() {
  useDocumentTitle("Utilisateurs — Administration");
  const { user: me } = useAuth();
  const users = useAsync(() => api.admin.users());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [password, setPassword] = useState("");
  const [amount, setAmount] = useState("");
  const [uname, setUname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users.data ?? [])
      .filter((u) => !q || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      .filter((u) => !filter || (filter === "admin" ? u.role === "admin" : filter === "banned" ? u.status === "banned" : u.role === "user"));
  }, [users.data, query, filter]);

  const apply = async () => {
    if (!action) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      if (action.kind === "password") {
        if (password.length < 8) { setError("Le mot de passe doit contenir au moins 8 caractères."); setBusy(false); return; }
        await api.admin.resetPassword(action.user.id, password);
        setOk(`Mot de passe de ${action.user.username} réinitialisé. Communiquez-le-lui par un canal sûr.`);
      } else if (action.kind === "points") {
        const n = Math.floor(Number(amount));
        if (!Number.isFinite(n) || n <= 0) { setError("Entrez un nombre de points supérieur à 0."); setBusy(false); return; }
        const updated = await api.admin.adjustPoints(action.user.id, -n);
        users.setData((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
        setOk(`Score de ${action.user.username} mis à jour : ${updated.points} pt(s).`);
      } else if (action.kind === "addpoints") {
        const n = Math.floor(Number(amount));
        if (!Number.isFinite(n) || n <= 0) { setError("Entrez un nombre de points supérieur à 0."); setBusy(false); return; }
        const updated = await api.admin.adjustPoints(action.user.id, n);
        users.setData((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
        setOk(`Score de ${action.user.username} mis à jour : ${updated.points} pt(s).`);
      } else if (action.kind === "username") {
        const v = uname.trim();
        if (v.length < 3) { setError("Le pseudo doit contenir au moins 3 caractères."); setBusy(false); return; }
        if (!/^[A-Za-z0-9_-]+$/.test(v)) { setError("Lettres, chiffres, « _ » et « - » uniquement."); setBusy(false); return; }
        const updated = await api.admin.setUsername(action.user.id, v);
        users.setData((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
        setOk(`${action.user.username} renommé en ${updated.username}.`);
      } else {
        const updated = action.kind === "role"
          ? await api.admin.setRole(action.user.id, action.role)
          : await api.admin.setStatus(action.user.id, action.status);
        users.setData((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
      }
      setAction(null);
      setPassword("");
      setAmount("");
      setUname("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible.");
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const userActions = (u: User) => {
    const self = u.id === me?.id;
    const why = self ? "Impossible sur votre propre compte" : undefined;
    return (
      <>
        <ActionButton label="Renommer" onClick={() => { setUname(u.username); setAction({ kind: "username", user: u }); }} />
        <ActionButton label="Mot de passe" onClick={() => setAction({ kind: "password", user: u })} />
        <ActionButton
          label="Ajouter des points" tone="brand" disabled={u.role === "admin"}
          title={u.role === "admin" ? "Les admins n'ont pas de score" : undefined}
          onClick={() => { setAmount(""); setAction({ kind: "addpoints", user: u }); }}
        />
        <ActionButton
          label="Retirer des points" tone="danger" disabled={u.role === "admin" || u.points <= 0}
          title={u.role === "admin" ? "Les admins n'ont pas de score" : u.points <= 0 ? "Aucun point à retirer" : undefined}
          onClick={() => { setAmount(""); setAction({ kind: "points", user: u }); }}
        />
        <ActionButton
          label={u.role === "admin" ? "Rétrograder" : "Promouvoir"} tone="brand" disabled={self} title={why}
          onClick={() => setAction({ kind: "role", user: u, role: u.role === "admin" ? "user" : "admin" })}
        />
        <ActionButton
          label={u.status === "banned" ? "Réactiver" : "Bannir"} tone={u.status === "banned" ? "neutral" : "danger"} disabled={self} title={why}
          onClick={() => setAction({ kind: "status", user: u, status: u.status === "banned" ? "active" : "banned" })}
        />
      </>
    );
  };

  const dialog = action ? {
    role: {
      title: action.kind === "role" && action.role === "admin" ? `Promouvoir ${action.user.username} administrateur ?` : `Retirer les droits admin de ${action.user.username} ?`,
      body: action.kind === "role" && action.role === "admin"
        ? "Il aura accès à toute l'administration : flags, comptes, réglages."
        : "Il redeviendra un joueur et apparaîtra au classement.",
      tone: "primary" as const, label: "Confirmer",
    },
    status: {
      title: action.kind === "status" && action.status === "banned" ? `Bannir ${action.user.username} ?` : `Réactiver ${action.user.username} ?`,
      body: action.kind === "status" && action.status === "banned"
        ? "Il sera déconnecté immédiatement et ne pourra plus se connecter."
        : "Il pourra de nouveau se connecter et jouer.",
      tone: action.kind === "status" && action.status === "banned" ? "danger" as const : "primary" as const,
      label: action.kind === "status" && action.status === "banned" ? "Bannir" : "Réactiver",
    },
    password: { title: `Nouveau mot de passe pour ${action.user.username}`, body: null, tone: "primary" as const, label: "Réinitialiser" },
    points: { title: `Retirer des points à ${action.user.username}`, body: null, tone: "danger" as const, label: "Retirer" },
    addpoints: { title: `Ajouter des points à ${action.user.username}`, body: null, tone: "primary" as const, label: "Ajouter" },
    username: { title: `Renommer ${action.user.username}`, body: null, tone: "primary" as const, label: "Renommer" },
  }[action.kind] : null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Utilisateurs" description={users.data ? `${users.data.length} comptes` : "Comptes joueurs et organisateurs."} />
      {error || users.error ? <Alert tone="danger" className="mb-4">{error || users.error}</Alert> : null}
      {ok ? <Alert tone="ok" className="mb-4">{ok}</Alert> : null}

      <Card className="overflow-hidden">
        <Toolbar search={query} onSearch={setQuery} placeholder="Pseudo ou e-mail">
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="col-span-2 w-full sm:w-48" aria-label="Filtre">
            <option value="">Tous les comptes</option>
            <option value="user">Joueurs</option>
            <option value="admin">Administrateurs</option>
            <option value="banned">Bannis</option>
          </Select>
        </Toolbar>
        {users.loading && !users.data ? (
          <div className="flex flex-col gap-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<IconUsers size={22} />} title="Aucun compte trouvé" />
        ) : (
          <>
            {/* Bureau : tableau */}
            <div className="hidden lg:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Compte</Th><Th>Rôle</Th><Th align="right">Points</Th>
                    <Th>Inscrit</Th><Th>Dernière connexion</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id} className="hover:bg-surface-2/50">
                      <Td>
                        <div className="font-medium">{u.username}{u.id === me?.id ? <span className="ml-2 text-xs text-brand">vous</span> : null}</div>
                        <div className="text-xs text-fg-mute">{u.email}</div>
                      </Td>
                      <Td><Badges u={u} /></Td>
                      <Td align="right" className="font-mono tabular-nums">{u.points}</Td>
                      <Td className="text-fg-mute whitespace-nowrap">{formatDate(u.created_at)}</Td>
                      <Td className="text-fg-mute whitespace-nowrap">{u.last_login_at ? timeAgo(u.last_login_at) : "—"}</Td>
                      <Td align="right"><Actions className="justify-end">{userActions(u)}</Actions></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            {/* Mobile / tablette : une carte par compte */}
            <ul className="divide-y divide-line lg:hidden">
              {rows.map((u) => (
                <li key={u.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">{u.username}{u.id === me?.id ? <span className="ml-2 text-xs text-brand">vous</span> : null}</div>
                      <div className="truncate text-xs text-fg-mute">{u.email}</div>
                      <div className="mt-2"><Badges u={u} /></div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-lg font-bold text-red-400">{u.points}</div>
                      <div className="text-[11px] text-fg-mute">inscrit {formatDate(u.created_at)}</div>
                    </div>
                  </div>
                  <Actions className="mt-3">{userActions(u)}</Actions>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={!!action}
        title={dialog?.title ?? ""}
        confirmLabel={dialog?.label}
        tone={dialog?.tone}
        busy={busy}
        onConfirm={apply}
        onCancel={() => { setAction(null); setPassword(""); setAmount(""); setUname(""); }}
      >
        {action?.kind === "username" ? (
          <Field label="Nouveau pseudo" htmlFor="uname" hint="3 à 50 caractères : lettres, chiffres, « _ » et « - ».">
            <Input id="uname" value={uname} onChange={(e) => setUname(e.target.value)} autoComplete="off" maxLength={50}
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) apply(); }} />
          </Field>
        ) : action?.kind === "password" ? (
          <Field label="Nouveau mot de passe" htmlFor="reset-pwd" hint="8 caractères minimum.">
            <PasswordInput id="reset-pwd" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
        ) : action?.kind === "points" ? (
          <Field label="Points à retirer" htmlFor="pts" hint={`Score actuel : ${action.user.points} pt(s). Le score ne descend pas sous 0.`}>
            <Input
              id="pts" type="number" min={1} step={1} value={amount} inputMode="numeric"
              onChange={(e) => setAmount(e.target.value)} placeholder="ex. 50"
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) apply(); }}
            />
          </Field>
        ) : action?.kind === "addpoints" ? (
          <Field label="Points à ajouter" htmlFor="pts-add" hint={`Score actuel : ${action.user.points} pt(s).`}>
            <Input
              id="pts-add" type="number" min={1} step={1} value={amount} inputMode="numeric"
              onChange={(e) => setAmount(e.target.value)} placeholder="ex. 50"
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) apply(); }}
            />
          </Field>
        ) : dialog?.body}
      </ConfirmDialog>
    </div>
  );
}

function Badges({ u }: { u: User }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {u.role === "admin" ? <Badge tone="brand">Admin</Badge> : <Badge>Joueur</Badge>}
      {u.status === "banned" ? <Badge tone="danger">Banni</Badge> : null}
    </div>
  );
}
