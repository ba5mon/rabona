"use client";
import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/api";
import { useArcadeAccess } from "@/lib/arcade";
import { useGolazoAccess } from "@/lib/golazo";
import type { LeaderboardRow } from "@/lib/shared";
import { T } from "@/components/T";
import { useLang } from "@/components/I18n";
import { ordinal } from "@/lib/i18n";
import { PixelIcon } from "@/components/PixelIcon";
import { ScoreBoard, Segments, type BoardEntry } from "@/components/ScoreBoard";

const PERIODS = [
  { id: "daily", label: "Today" },
  { id: "weekly", label: "Week" },
  { id: "monthly", label: "Month" },
  { id: "alltime", label: "All-time" },
] as const;
const WHO = [{ id: "all", label: "Everyone" }, { id: "friends", label: "Friends" }] as const;

export default function LeaderboardPage() {
  const { lang } = useLang();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("daily");
  const [who, setWho] = useState<"all" | "friends">("all");
  const friends = who === "friends";
  const arcade = useArcadeAccess().data;
  const golazo = useGolazoAccess().data;
  const { data, loading, error, reload } = useApi<{ rows: LeaderboardRow[]; range: string; you: LeaderboardRow | null; totalPlayers: number }>(
    `/api/leaderboard?period=${period}${friends ? "&friends=1" : ""}`,
  );
  // like a league table: P (games played) on the longer tables, then the streak
  const cols = [...(period !== "daily" ? [{ label: "P", title: "Games played" }] : []), { label: "Streak" }];
  const entry = (r: LeaderboardRow): BoardEntry => ({
    ...r,
    cells: [
      ...(period !== "daily" ? [r.games] : []),
      r.streak > 0 ? <span className="inline-flex items-center gap-0.5">{r.streak}<span style={{ color: "#ff9f1c" }}><PixelIcon name="flame" size={9} /></span></span> : <span className="text-dim">–</span>,
    ],
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="text-center">
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"High scores"}</T></h1>
        <p className="mt-1 text-sm text-muted"><T>{"Real players only, ranked by rarity points."}</T></p>
        {/* the date line and the "You're …" line keep their space while loading, so nothing below jumps when they fill in */}
        <p className="scoreboard min-h-[1.5em] text-dim">{data?.range ?? "\u00a0"}</p>
      </div>

      <div className="grid gap-2">
        <Segments items={PERIODS} value={period} onChange={setPeriod} />
        <Segments items={WHO} value={who} onChange={setWho} tone="cyan" />
      </div>

      {!data && <p className="board-you invisible px-4 py-3 text-sm" aria-hidden><span className="scoreboard text-2xl leading-none">0</span></p>}
      {data && (
        <p className="board-you flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted" aria-live="polite">
          {data.you ? (
            <>
              <span><T>{"You're"}</T> <span className="scoreboard text-lg text-pitch">{ordinal(data.you.rank, lang)}</span> <T>{"of"}</T> <span className="scoreboard text-lg text-chalk">{data.totalPlayers}</span></span>
              <span className="scoreboard text-2xl leading-none text-gold">{data.you.score} <span className="pixel text-[7px] uppercase text-dim"><T>{"pts"}</T></span></span>
            </>
          ) : (
            <span><T>{"You're not on this table yet."}</T> <Link href="/play" className="text-pitch underline"><T>{"Play today's game"}</T></Link> <T>{"to get a rank."}</T></span>
          )}
        </p>
      )}

      {loading && !data && <div className="board h-80 animate-pulse" />}
      {error && <p className="board p-6 text-danger">{error.message} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>}
      {data && (
        <ScoreBoard cols={cols} rows={data.rows.map(entry)} you={data.you ? entry(data.you) : null} empty={<>
          <p className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Empty table"}</T></p>
          <p className="mt-1 text-muted">{friends ? <T>{"Add friends from your profile with their friend code."}</T> : <T>{"No completed games in this period yet."}</T>}</p>
          <Link href={friends ? "/profile" : "/play"} className="btn-primary mt-5">{friends ? <T>{"Add friends"}</T> : <T>{"Play now"}</T>}</Link>
        </>} />
      )}

      {/* what sits under the table only appears with it: nothing on screen moves when the table fills in */}
      {data && (arcade?.open || golazo?.open) && (
        <div className="grid grid-cols-2 gap-2">
          {golazo?.open && <Link href="/golazo/play" className="board-link pixel px-3 py-3 text-center text-[8px] uppercase text-gold"><T>{"Daily GOLAZO"}</T> ▶</Link>}
          {arcade?.open && <Link href="/arcade" className="board-link pixel px-3 py-3 text-center text-[8px] uppercase text-cyan"><T>{"Keepy-Uppy"}</T> ▶</Link>}
        </div>
      )}
      {data && <p className="text-center text-xs text-dim"><T>{"Weekly tables run Monday to Sunday and monthly tables from the 1st to the last day of the month (UTC). Today's table fills in as players finish."}</T></p>}
    </div>
  );
}
