"use client";
import Link from "next/link";
import { useState } from "react";
import { KitAvatar } from "@/components/KitAvatar";
import { useApi } from "@/lib/api";
import type { LeaderboardRow } from "@/lib/shared";

const PERIODS = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "alltime", label: "All-time" },
] as const;

export default function LeaderboardPage() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("daily");
  const [friends, setFriends] = useState(false);
  const { data, loading, error, reload } = useApi<{ rows: LeaderboardRow[]; range: string }>(
    `/api/leaderboard?period=${period}${friends ? "&friends=1" : ""}`,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-5xl font-black uppercase leading-none">League tables</h1>
          <p className="mt-2 text-muted">Real players only, ranked by rarity points. {data?.range && <span className="scoreboard text-dim">{data.range}</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-full border border-line-strong p-1" role="tablist">
            {PERIODS.map((p) => (
              <button key={p.id} role="tab" aria-selected={period === p.id} onClick={() => setPeriod(p.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${period === p.id ? "bg-pitch text-bg" : "text-muted hover:text-chalk"}`}>
                {p.label}
              </button>
            ))}
          </div>
          <button onClick={() => setFriends((f) => !f)} aria-pressed={friends}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${friends ? "border-pitch bg-pitch/10 text-pitch" : "border-line-strong text-muted hover:text-chalk"}`}>
            👥 Friends
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="grid grid-cols-[3rem_1fr_4.5rem_4.5rem] gap-2 border-b border-line px-4 py-3 text-[.7rem] font-bold uppercase tracking-[.16em] text-dim sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem]">
          <span>Pos</span><span>Player</span><span className="text-right">{period === "daily" ? "Games" : "Played"}</span><span className="text-right">Streak</span><span className="hidden text-right sm:block">Points</span>
        </div>
        {loading && !data && <div className="h-40 animate-pulse" />}
        {error && <p className="p-6 text-danger">{error.message} <button className="underline" onClick={reload}>Retry</button></p>}
        {data && data.rows.length === 0 && (
          <div className="p-10 text-center">
            <p className="display text-2xl font-extrabold uppercase">Empty table</p>
            <p className="mt-1 text-muted">{friends ? "Add friends from your profile with their friend code." : "No completed games in this period yet."}</p>
            <Link href={friends ? "/profile" : "/play"} className="btn-primary mt-5">{friends ? "Add friends" : "Play now"}</Link>
          </div>
        )}
        <ol>
          {data?.rows.map((r) => (
            <li key={r.playerId}
              className={`grid grid-cols-[3rem_1fr_4.5rem_4.5rem] items-center gap-2 border-b border-line px-4 py-3 last:border-0 sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem] ${r.isYou ? "bg-pitch/8" : ""}`}>
              <span className={`scoreboard text-lg font-bold ${r.rank <= 3 ? "text-gold" : "text-muted"}`}>{r.rank}</span>
              <span className="flex min-w-0 items-center gap-3">
                <KitAvatar avatar={r.avatar} size={34} />
                <span className="min-w-0">
                  <span className={`block truncate font-semibold ${r.isYou ? "text-pitch" : ""}`}>{r.name}{r.isYou && " (you)"}</span>
                  <span className="scoreboard block text-xs text-muted sm:hidden">{r.score} pts</span>
                </span>
              </span>
              <span className="scoreboard text-right text-muted">{r.games}</span>
              <span className="scoreboard text-right">{r.streak > 0 ? `${r.streak}🔥` : "–"}</span>
              <span className="scoreboard hidden text-right text-lg font-bold sm:block">{r.score}</span>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-xs text-dim">Weekly tables run Monday to Sunday (UTC). Today's points are live until the reset.</p>
    </div>
  );
}
