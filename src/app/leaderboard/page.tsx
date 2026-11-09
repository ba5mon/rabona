"use client";
import Link from "next/link";
import { useState } from "react";
import { PlayerAvatar, PlayerName } from "@/components/PlayerAvatar";
import { useApi } from "@/lib/api";
import { useArcadeAccess } from "@/lib/arcade";
import type { LeaderboardRow } from "@/lib/shared";
import { VipBadge } from "@/components/VipBadge";
import { TrophyBadges } from "@/components/TrophyBadge";
import { T } from "@/components/T";
import { useLang } from "@/components/I18n";
import { ordinal } from "@/lib/i18n";
import { PixelIcon } from "@/components/PixelIcon";

const PERIODS = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "alltime", label: "All-time" },
] as const;

export default function LeaderboardPage() {
  const { lang } = useLang();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("daily");
  const [friends, setFriends] = useState(false);
  const arcade = useArcadeAccess().data;
  const { data, loading, error, reload } = useApi<{ rows: LeaderboardRow[]; range: string; you: LeaderboardRow | null; totalPlayers: number }>(
    `/api/leaderboard?period=${period}${friends ? "&friends=1" : ""}`,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"High scores"}</T></h1>
          <p className="mt-2 text-muted"><T>{"Real players only, ranked by rarity points."}</T> {data?.range && <span className="scoreboard text-dim">{data.range}</span>}</p>
          {arcade?.open && <p className="mt-1 text-sm"><Link href="/arcade" className="text-cyan underline"><T>{"Keepy-Uppy high scores →"}</T></Link></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex border-4 border-edge bg-[#0b0822]" role="tablist">
            {PERIODS.map((p) => (
              <button key={p.id} role="tab" aria-selected={period === p.id} onClick={() => setPeriod(p.id)}
                className={`pixel px-3 py-2 text-[9px] uppercase ${period === p.id ? "bg-pitch text-edge" : "text-muted hover:text-chalk"}`}>
                <T>{p.label}</T>
              </button>
            ))}
          </div>
          <button onClick={() => setFriends((f) => !f)} aria-pressed={friends}
            className={`pixel border-4 border-edge px-3 py-2 text-[9px] uppercase ${friends ? "bg-cyan text-edge" : "bg-[#0b0822] text-muted hover:text-chalk"}`}>
            <T>{"Friends"}</T>
          </button>
        </div>
      </div>

      {data && (
        <p className="card px-4 py-3 text-muted" aria-live="polite">
          {data.you ? (
            <><T>{"You're"}</T> <span className="scoreboard text-pitch">{ordinal(data.you.rank, lang)}</span> <T>{"of"}</T>{" "}
              <span className="scoreboard text-chalk">{data.totalPlayers}</span> <T>{"with"}</T>{" "}
              <span className="scoreboard text-gold">{data.you.score}</span> <T>{"pts."}</T></>
          ) : (
            <><T>{"You're not on this table yet."}</T> <Link href="/play" className="text-pitch underline"><T>{"Play today's game"}</T></Link> <T>{"to get a rank."}</T></>
          )}
        </p>
      )}

      <div className="card overflow-hidden">
        <div className="grid grid-cols-[3rem_1fr_4.5rem_4.5rem] gap-2 border-b border-line px-4 py-3 text-[.7rem] font-bold uppercase tracking-[.16em] text-dim sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem]">
          <span><T>{"Pos"}</T></span><span><T>{"Player"}</T></span><span className="text-right">{period === "daily" ? <T>{"Games"}</T> : <T>{"Played"}</T>}</span><span className="text-right"><T>{"Streak"}</T></span><span className="hidden text-right sm:block"><T>{"Points"}</T></span>
        </div>
        {loading && !data && <div className="h-40 animate-pulse" />}
        {error && <p className="p-6 text-danger">{error.message} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>}
        {data && data.rows.length === 0 && (
          <div className="p-10 text-center">
            <p className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Empty table"}</T></p>
            <p className="mt-1 text-muted">{friends ? <T>{"Add friends from your profile with their friend code."}</T> : <T>{"No completed games in this period yet."}</T>}</p>
            <Link href={friends ? "/profile" : "/play"} className="btn-primary mt-5">{friends ? <T>{"Add friends"}</T> : <T>{"Play now"}</T>}</Link>
          </div>
        )}
        <ol>
          {data?.rows.map((r) => <Row key={r.playerId} r={r} />)}
        </ol>
        {/* Outside the top 100: the player's own row, after a gap, so they always see where they stand. */}
        {data?.you && !data.rows.some((r) => r.isYou) && (
          <div className="border-t-4 border-edge bg-[#0b0822]">
            <p className="pixel px-4 pt-3 text-[9px] uppercase text-dim"><T>{"Your position"}</T></p>
            <ol><Row r={data.you} /></ol>
          </div>
        )}
      </div>
      <p className="text-xs text-dim"><T>{"Weekly tables run Monday to Sunday and monthly tables from the 1st to the last day of the month (UTC). Today's table fills in as players finish."}</T></p>
    </div>
  );
}

function Row({ r }: { r: LeaderboardRow }) {
  const { lang } = useLang();
  return (
    <li
      className={`grid grid-cols-[3rem_1fr_4.5rem_4.5rem] items-center gap-2 border-b border-line px-4 py-3 last:border-0 sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem] ${r.isYou ? "bg-pitch/8" : ""}`}>
      <span className={`pixel text-[10px] ${r.rank === 1 ? "text-gold" : r.rank === 2 ? "text-chalk" : r.rank === 3 ? "text-[#ff9f1c]" : r.isYou ? "text-pitch" : "text-dim"}`}>
        {ordinal(r.rank, lang)}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <PlayerAvatar avatar={r.avatar} look={r.look} size={34} />
        <span className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className={`min-w-0 max-w-full truncate font-semibold ${r.isYou ? "text-pitch" : ""}`}><PlayerName name={r.name} look={r.look} />{r.isYou && <T>{" (you)"}</T>}</span>
            <TrophyBadges holds={r.holds} />
            {r.vip && <span className="hidden sm:inline-flex"><VipBadge /></span>}
          </span>
          {/* Phones: the badge sits under the name so it doesn't squeeze it. */}
          <span className="scoreboard flex items-center gap-1.5 text-xs text-muted sm:hidden"><span className="whitespace-nowrap">{r.score} <T>{"pts"}</T></span>{r.vip && <VipBadge />}</span>
        </span>
      </span>
      <span className="scoreboard text-right text-muted">{r.games}</span>
      <span className="scoreboard text-right">{r.streak > 0 ? <>{r.streak}<span style={{ color: "#ff9f1c" }}><PixelIcon name="flame" size={12} /></span></> : "–"}</span>
      <span className="scoreboard hidden text-right text-3xl leading-none text-gold sm:block">{String(r.score).padStart(3, "0")}</span>
    </li>
  );
}
