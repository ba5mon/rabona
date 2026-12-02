"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";

/** Restore a streak a player lost through a site problem: find them, then credit the missed day(s). See server/streak-credits.ts. */
interface Player {
  id: string; name: string; email: string | null; currentStreak: number; longestStreak: number;
  played: string[]; credits: string[]; gaps: string[];
}

export default function AdminStreaksPage() {
  const [q, setQ] = useState("");
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { setPlayers((await api<{ players: Player[] }>(`/api/admin/streaks?q=${encodeURIComponent(q)}`)).players); }
    catch (e2) { setErr((e2 as Error).message); }
    finally { setBusy(false); }
  }
  async function credit(p: Player, dates: string[], remove = false) {
    if (!remove && !confirm(`Credit ${dates.join(", ")} to ${p.name}'s streak?`)) return;
    setErr(null);
    try {
      const r = await api<{ player: Player }>("/api/admin/streaks", { method: "POST", json: { playerId: p.id, dates, remove } });
      setPlayers((list) => list?.map((x) => (x.id === p.id ? r.player : x)) ?? null);
    } catch (e2) { setErr((e2 as Error).message); }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="pixel text-lg uppercase">Restore a streak</h1>
        <p className="mt-1 text-sm text-muted">
          For a player who lost their streak through a site problem. Credited days count toward the streak only: no game, points or coins.
          {" "}<Link href="/admin/questions" className="text-cyan underline">Admin →</Link>
        </p>
      </div>
      <form onSubmit={search} className="card flex gap-2 p-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Player name or email" className="input-pitch flex-1 !py-2 !text-base" aria-label="Player name or email" />
        <button className="btn-primary" disabled={busy || q.trim().length < 2}>Find</button>
      </form>
      {err && <p className="text-danger">{err}</p>}
      {players?.length === 0 && <p className="text-muted">No player matches.</p>}
      {players?.map((p) => (
        <div key={p.id} className="card space-y-3 p-4">
          <div>
            <p className="pixel text-sm">{p.name}</p>
            <p className="text-xs text-dim">{p.email ?? "no account"} · {p.id}</p>
            <p className="mt-1">Streak now <b>{p.currentStreak}</b> · longest {p.longestStreak}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-dim">Missed days (last 30)</p>
            {p.gaps.length ? (
              <div className="mt-1 flex flex-wrap gap-2">
                {p.gaps.map((d) => <button key={d} className="btn-ghost !px-2 !py-1 !text-[10px]" onClick={() => credit(p, [d])}>Credit {d}</button>)}
              </div>
            ) : <p className="text-sm text-muted">None</p>}
          </div>
          {p.credits.length > 0 && (
            <div>
              <p className="text-xs uppercase text-dim">Credited days</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {p.credits.map((d) => <button key={d} className="btn-ghost !px-2 !py-1 !text-[10px]" title="Remove this credit" onClick={() => credit(p, [d], true)}>{d} ✕</button>)}
              </div>
            </div>
          )}
          <p className="text-xs text-dim">Played: {p.played.join(", ") || "never"}</p>
        </div>
      ))}
    </div>
  );
}
