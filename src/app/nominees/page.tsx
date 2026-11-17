"use client";
import Link from "next/link";
import { useState } from "react";
import type { Look } from "@/lib/store-items";
import { LiveCountdown } from "@/components/Countdown";
import { AWARD_NAMES } from "@/components/TrophyBadge";
import { ScoreBoard, Segments, type BoardEntry } from "@/components/ScoreBoard";
import { useApi } from "@/lib/api";
import type { AwardKind } from "@/lib/shared";
import { T } from "@/components/T";
import { useLang } from "@/components/I18n";

interface Row {
  rank: number; playerId: string; name: string; avatar: string; vip: boolean; isYou: boolean;
  points: number; daily: number; keepy: number; games: number; holds: AwardKind[]; look?: Look;
}
interface Payload {
  kind: AwardKind; key: string; from: string; to: string; decidesIn: number; keepyCounts: boolean;
  rows: Row[]; you: Row | null; players: number;
  holder: { playerId: string; name: string; points: number; from: string; to: string } | null;
}

const fmtDay = (d: string, locale: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
const period = (p: { kind: AwardKind; from: string; to: string; key: string }, locale: string) =>
  p.kind === "week" ? `${fmtDay(p.from, locale)} – ${fmtDay(p.to, locale)}`
  : p.kind === "month" ? new Date(`${p.from}T00:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })
  : p.key;

/** The cup, drawn in pixels: bronze for the week, silver for the month, gold for the year (as the badges). */
const CUP = ["KKKKKKKKKKK", "KYYYYYYYYYK", "KYWYYYYYYYKKK", "KYWYYYYYYYK.K", "KYWYYYYYYYKKK", ".KYYYYYYYK", "..KYYYYYK", "...KKYKK", "....KYK", "...KKYKK", "..KYYYYYK", "..KKKKKKK"];
const CUP_COLORS: Record<AwardKind, [string, string]> = { week: ["#ff9f1c", "#ffd08a"], month: ["#d9e2f2", "#ffffff"], year: ["#ffd23f", "#fff6c2"] };
function Cup({ kind, size = 64 }: { kind: AwardKind; size?: number }) {
  const [c, hi] = CUP_COLORS[kind];
  const cells = CUP.flatMap((row, y) => [...row].map((ch, x) => ({ ch, x, y })));
  // the left handle mirrors the right one
  const left = [{ x: -2, y: 2 }, { x: -1, y: 2 }, { x: -2, y: 3 }, { x: -2, y: 4 }, { x: -1, y: 4 }];
  return (
    <svg width={size} height={size * 12 / 15} viewBox="-2 0 15 12" shapeRendering="crispEdges" aria-hidden className="cup shrink-0">
      {left.map((p, i) => <rect key={`l${i}`} x={p.x} y={p.y} width="1" height="1" fill="#07051a" />)}
      {cells.map(({ ch, x, y }) => ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={ch === "K" ? "#07051a" : ch === "W" ? hi : c} />)}
    </svg>
  );
}

const KIND_TABS = [{ id: "week", label: "Week" }, { id: "month", label: "Month" }, { id: "year", label: "Year" }] as const;

export default function NomineesPage() {
  const { locale } = useLang();
  const [kind, setKind] = useState<AwardKind>("week");
  const { data, loading, error, reload } = useApi<Payload>(`/api/nominees?kind=${kind}`);
  const entry = (r: Row): BoardEntry => ({
    ...r, score: r.points,
    cells: data?.keepyCounts ? [r.daily, r.keepy] : [r.daily],
  });
  // where the points come from: the daily answers, and the Keepy-Uppy bonus
  const cols = data?.keepyCounts ? [{ label: "Quiz", title: "Points from daily answers" }, { label: "Keepy", title: "Keepy-Uppy bonus" }] : [{ label: "Quiz" }];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="text-center">
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"Nominees"}</T></h1>
        {/* both versions of the sentence share one grid cell, so its height is the longer one's before and after loading */}
        <p className="mt-1 grid text-sm text-muted">
          <span className="[grid-area:1/1]"><T>{"The race for the season's awards. Points from your daily answers"}</T>{data?.keepyCounts ? <T>{" plus a Keepy-Uppy bonus for each day's finish"}</T> : ""}<T>{". Whoever leads when the clock runs out takes the trophy, and keeps the badge next to their name until the next winner."}</T></span>
          <span className="invisible [grid-area:1/1]" aria-hidden><T>{"The race for the season's awards. Points from your daily answers"}</T><T>{" plus a Keepy-Uppy bonus for each day's finish"}</T><T>{". Whoever leads when the clock runs out takes the trophy, and keeps the badge next to their name until the next winner."}</T></span>
        </p>
      </div>

      <Segments items={KIND_TABS} value={kind} onChange={setKind} tone="gold" />

      {data && (
        <div className="board p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <Cup kind={data.kind} size={68} />
            <div className="min-w-0 flex-1">
              <p className="pixel text-[10px] uppercase leading-relaxed text-gold sm:text-xs"><T>{AWARD_NAMES[data.kind]}</T></p>
              <p className="text-sm text-muted">{period(data, locale)}</p>
              <p className="pixel mt-2 text-[7px] uppercase text-dim"><T>{"Decided in"}</T></p>
              <LiveCountdown ms={data.decidesIn} className="block text-3xl leading-none text-gold" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t-2 border-[rgba(255,246,227,.08)] pt-3 text-sm">
            <span className="pixel text-[7px] uppercase text-dim"><T>{"Holder:"}</T></span>
            {data.holder ? (
              <span className="min-w-0 text-right">
                <span className="block truncate font-semibold text-chalk">{data.holder.name}</span>
                <span className="block text-xs text-dim">{period({ kind: data.kind, key: data.holder.from.slice(0, data.kind === "year" ? 4 : 7), from: data.holder.from, to: data.holder.to }, locale)} · {data.holder.points} <T>{"pts"}</T></span>
              </span>
            ) : <span className="text-right text-xs text-muted"><T>{"No holder yet. The first winner is crowned when this"}</T> <T>{data.kind}</T> <T>{"ends."}</T></span>}
          </div>
        </div>
      )}

      {data && (
        <p className="board-you flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted" aria-live="polite">
          {data.you ? (
            <>
              <span><T>{"You're"}</T> <span className="scoreboard text-lg text-pitch">#{data.you.rank}</span> <T>{"of"}</T> <span className="scoreboard text-lg text-chalk">{data.players}</span></span>
              <span className="scoreboard text-2xl leading-none text-gold">{data.you.points} <span className="pixel text-[7px] uppercase text-dim"><T>{"pts"}</T></span></span>
            </>
          ) : <span><T>{"You're not a nominee yet."}</T> <Link href="/play" className="text-pitch underline"><T>{"Play today's game"}</T></Link> <T>{"to enter the race."}</T></span>}
        </p>
      )}

      {loading && !data && <div className="board h-80 animate-pulse" />}
      {error && <p className="board p-6 text-danger">{error.message} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>}
      {data && (
        <ScoreBoard cols={cols} rows={data.rows.map(entry)} you={data.you ? entry(data.you) : null} empty={<>
          <p className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"No nominees yet"}</T></p>
          <Link href="/play" className="btn-primary mt-5"><T>{"Play now"}</T></Link>
        </>} />
      )}

      {/* the note under the table only appears with it, so it never jumps down when the table fills in */}
      {data && <p className="text-center text-xs text-dim">
        <T>{"Weeks run Monday to Sunday, months from the 1st to the last day, and the year to 31 December (UTC). Ties go to the player with fewer games played."}</T>
        {data?.keepyCounts && <T>{" Keepy-Uppy bonus per day: 1st +50, 2nd +40, 3rd +30, 4th–10th +15, any ranked score +5."}</T>}
      </p>}
    </div>
  );
}
