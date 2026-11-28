"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useRequireAuth } from "@/lib/auth";
import type { Mission } from "@/lib/types";

export default function MissionsPage() {
  const user = useRequireAuth();
  const data = useAsync(() => api.missions(), []);
  if (!user) return null;
  if (data.loading) return <p className="text-sm text-zinc-500">Chargement des missions…</p>;
  if (data.error) return <p className="rounded-lg border border-red-500/30 p-4 text-red-400">{data.error}</p>;
  return <div className="mx-auto max-w-3xl space-y-4"><header><p className="font-mono text-xs tracking-[.2em] text-zinc-500">PIGHACK OPERATIONS</p><h1 className="mt-1 text-3xl font-bold">Missions</h1></header>{(data.data || []).map((mission) => <MissionCard key={mission.slug} mission={mission} />)}</div>;
}

function MissionCard({ mission }: { mission: Mission }) {
  const [flag, setFlag] = useState(""); const [feedback, setFeedback] = useState<string | null>(null); const [solved, setSolved] = useState(mission.flag?.solved || false);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); try { const result = await api.submitMissionFlag(mission.slug, flag); setFeedback(result.message); if (result.correct) setSolved(true); } catch (error) { setFeedback(error instanceof Error ? error.message : "Validation impossible."); } };
  return <article className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{mission.title}</h2><p className="mt-1 text-xs text-zinc-500">Auteur : {mission.author_name} · {mission.categories.join(" · ")}</p></div>{solved ? <span className="rounded bg-emerald-500/15 px-3 py-1 text-sm text-emerald-300">Validée</span> : null}</div>{mission.flag ? <form onSubmit={submit} className="mt-5 flex flex-wrap gap-2"><input value={flag} onChange={(event) => setFlag(event.target.value)} placeholder={mission.flag.format} disabled={solved} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm"/><button disabled={solved || !flag.trim()} className="rounded-lg bg-cyan-300 px-4 py-2 font-semibold text-zinc-950">Valider</button></form> : null}{feedback ? <p className="mt-3 text-sm text-zinc-300">{feedback}</p> : null}{mission.challenges.length ? <ul className="mt-5 border-t border-zinc-800 pt-4 text-sm">{mission.challenges.map((challenge) => <li key={challenge.slug} className="flex items-center justify-between py-1"><span>{challenge.title}</span>{challenge.unlocked ? <Link className="text-cyan-300 hover:underline" href={`/defi/?slug=${challenge.slug}`}>Ouvrir</Link> : <span className="text-zinc-600">Verrouillé</span>}</li>)}</ul> : null}</article>;
}
