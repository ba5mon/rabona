"use client";
import Link from "next/link";
import { useState } from "react";
import { PlayerAvatar, PlayerName } from "@/components/PlayerAvatar";
import type { Look } from "@/lib/store-items";
import { LiveCountdown } from "@/components/Countdown";
import { AWARD_NAMES, TrophyBadge, TrophyBadges } from "@/components/TrophyBadge";
import { VipBadge } from "@/components/VipBadge";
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

const TABS: { id: AwardKind; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

const fmtDay = (d: string, locale: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
const period = (p: { kind: AwardKind; from: string; to: string; key: string }, locale: string) =>
  p.kind === "week" ? `${fmtDay(p.from, locale)} – ${fmtDay(p.to, locale)}`
  : p.kind === "month" ? new Date(`${p.from}T00:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })
  : p.key;

export default function NomineesPage() {
  const { locale } = useLang();
  const [kind, setKind] = useState<AwardKind>("week");
  const { data, loading, error, reload } = useApi<Payload>(`/api/nominees?kind=${kind}`);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"Nominees"}</T></h1>
        <p className="mt-2 text-muted">
          <T>{"The race for the season's awards. Points from your daily answers"}</T>{data?.keepyCounts ? <T>{" plus a Keepy-Uppy bonus for each day's finish"}</T> : ""}<T>{". Whoever leads when the clock runs out takes the trophy, and keeps the badge next to their name until the next winner."}</T>
        </p>
      </div>

      <div className="flex border-4 border-edge bg-[#0b0822]" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={kind === t.id} onClick={() => setKind(t.id)}
            className={`pixel flex-1 px-2 py-3 text-[9px] uppercase sm:text-[10px] ${kind === t.id ? "bg-pitch text-edge" : "text-muted hover:text-chalk"}`}>
            <T>{t.label}</T>
          </button>
        ))}
      </div>

      {data && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card p-4">
            <p className="pixel text-[9px] uppercase text-dim"><T>{AWARD_NAMES[data.kind]}</T> · {period(data, locale)}</p>
            <p className="mt-2 text-muted"><T>{"Decided in"}</T> <LiveCountdown ms={data.decidesIn} className="text-gold" /></p>
            <p className="mt-1 text-xs text-dim">{data.kind === "year" ? <T>{"When 31 December ends (UTC)."}</T> : data.kind === "month" ? <T>{"When the last day of the month ends (UTC)."}</T> : <T>{"When Sunday ends (UTC)."}</T>}</p>
          </div>
          <div className="card flex items-center gap-3 p-4">
            <TrophyBadge kind={data.kind} />
            {data.holder ? (
              <p className="min-w-0 text-muted">
                <T>{"Holder:"}</T> <span className="font-semibold text-chalk">{data.holder.name}</span>{" "}
                <span className="text-xs text-dim">({period({ kind: data.kind, key: data.holder.from.slice(0, data.kind === "year" ? 4 : 7), from: data.holder.from, to: data.holder.to }, locale)}, {data.holder.points} <T>{"pts)"}</T></span>
              </p>
            ) : <p className="text-muted"><T>{"No holder yet. The first winner is crowned when this"}</T> {data.kind} <T>{"ends."}</T></p>}
          </div>
        </div>
      )}

      {data && (
        <p className="card px-4 py-3 text-muted" aria-live="polite">
          {data.you ? <><T>{"You're"}</T> <span className="scoreboard text-pitch">#{data.you.rank}</span> <T>{"of"}</T> <span className="scoreboard text-chalk">{data.players}</span> <T>{"nominees with"}</T> <span className="scoreboard text-gold">{data.you.points}</span> <T>{"pts."}</T></>
            : <><T>{"You're not a nominee yet."}</T> <Link href="/play" className="text-pitch underline"><T>{"Play today's game"}</T></Link> <T>{"to enter the race."}</T></>}
        </p>
      )}

      <div className="card overflow-hidden">
        <div className="grid grid-cols-[3rem_1fr_5rem] gap-2 border-b border-line px-4 py-3 text-[.7rem] font-bold uppercase tracking-[.16em] text-dim sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem]">
          <span><T>{"Pos"}</T></span><span><T>{"Nominee"}</T></span><span className="hidden text-right sm:block"><T>{"Answers"}</T></span><span className="hidden text-right sm:block"><T>{"Keepy"}</T></span><span className="text-right"><T>{"Points"}</T></span>
        </div>
        {loading && !data && <div className="h-40 animate-pulse" />}
        {error && <p className="p-6 text-danger">{error.message} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>}
        {data && data.rows.length === 0 && (
          <div className="p-10 text-center">
            <p className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"No nominees yet"}</T></p>
            <Link href="/play" className="btn-primary mt-5"><T>{"Play now"}</T></Link>
          </div>
        )}
        <ol>{data?.rows.map((r) => <NomineeRow key={r.playerId} r={r} />)}</ol>
        {data?.you && !data.rows.some((r) => r.isYou) && (
          <div className="border-t-4 border-edge bg-[#0b0822]">
            <p className="pixel px-4 pt-3 text-[9px] uppercase text-dim"><T>{"Your position"}</T></p>
            <ol><NomineeRow r={data.you} /></ol>
          </div>
        )}
      </div>
      <p className="text-xs text-dim">
        <T>{"Weeks run Monday to Sunday, months from the 1st to the last day, and the year to 31 December (UTC). Ties go to the player with fewer games played."}</T>
        {data?.keepyCounts && <T>{" Keepy-Uppy bonus per day: 1st +50, 2nd +40, 3rd +30, 4th–10th +15, any ranked score +5."}</T>}
      </p>
    </div>
  );
}

function NomineeRow({ r }: { r: Row }) {
  return (
    <li className={`grid grid-cols-[3rem_1fr_5rem] items-center gap-2 border-b border-line px-4 py-3 last:border-0 sm:grid-cols-[3.5rem_1fr_5rem_5rem_6rem] ${r.isYou ? "bg-pitch/8" : ""}`}>
      <span className={`pixel text-[10px] ${r.rank === 1 ? "text-gold" : r.rank === 2 ? "text-chalk" : r.rank === 3 ? "text-[#ff9f1c]" : r.isYou ? "text-pitch" : "text-dim"}`}>#{r.rank}</span>
      <span className="flex min-w-0 items-center gap-3">
        <PlayerAvatar avatar={r.avatar} look={r.look} size={34} />
        <span className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className={`truncate font-semibold ${r.isYou ? "text-pitch" : ""}`}><PlayerName name={r.name} look={r.look} />{r.isYou && <T>{" (you)"}</T>}</span>
            <TrophyBadges holds={r.holds} />
            {r.vip && <VipBadge />}
          </span>
          <span className="scoreboard text-xs text-muted sm:hidden">{r.daily} <T>{"answers ·"}</T> {r.keepy} <T>{"keepy"}</T></span>
        </span>
      </span>
      <span className="scoreboard hidden text-right text-muted sm:block">{r.daily}</span>
      <span className="scoreboard hidden text-right text-muted sm:block">{r.keepy}</span>
      <span className="scoreboard text-right text-2xl leading-none text-gold">{r.points}</span>
    </li>
  );
}
