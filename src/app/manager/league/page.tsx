"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApi } from "@/lib/api";
import { KitAvatar } from "@/components/KitAvatar";
import { T } from "@/components/T";
import { useLang, useT } from "@/components/I18n";
import { LeagueTable, leagueName } from "@/components/manager/LeagueTable";
import { MATCHDAYS, type TableRow, type TeamTag } from "@/lib/manager";

interface Fixture { md: number; date: string; at: number; home: TeamTag; away: TeamTag; score: [number, number] | null; index: number }
interface League { id: string; season: number; tier: number; n: number; md: number; table: TableRow[]; fixtures: Fixture[]; mine: boolean }

/** A league: its table and one matchday's results (or fixtures to come), with arrows to step through the season. */
export default function LeaguePage() {
  return <Suspense fallback={<div className="card mx-auto h-72 max-w-3xl animate-pulse" />}><League /></Suspense>;
}

function League() {
  const tr = useT();
  const { locale } = useLang();
  const id = useSearchParams().get("id") ?? "";
  const [md, setMd] = useState<number | null>(null);
  const { data, error } = useApi<League>(`/api/manager?league=${encodeURIComponent(id)}${md ? `&md=${md}` : ""}`);
  if (error) return <p className="card mx-auto max-w-md p-6 text-center text-danger">{error.message}</p>;
  if (!data) return <div className="card mx-auto h-72 max-w-3xl animate-pulse" />;
  const day = new Date(`${data.fixtures[0]?.date}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/manager" className="pixel text-[9px] uppercase text-cyan underline">◄ <T>{"RABONA Manager"}</T></Link>
        <h1 className="pixel mt-3 text-xl uppercase leading-relaxed text-pitch">{leagueName(data.tier, data.n, tr)}</h1>
        <p className="text-muted"><T>{"Season"}</T> {data.season}</p>
      </div>
      <div className="card">
        <div className="flex items-center justify-between gap-2 border-b-4 border-edge px-3 py-2">
          <button className="btn-ghost !px-3 !py-1.5" disabled={data.md <= 1} onClick={() => setMd(data.md - 1)} aria-label={tr("Previous matchday")}>◄</button>
          <p className="text-center"><span className="pixel text-[10px] uppercase text-gold"><T>{"Matchday"}</T> {data.md}/{MATCHDAYS}</span><br /><span className="text-xs text-dim">{day}, 18:00 UTC</span></p>
          <button className="btn-ghost !px-3 !py-1.5" disabled={data.md >= MATCHDAYS} onClick={() => setMd(data.md + 1)} aria-label={tr("Next matchday")}>►</button>
        </div>
        <ul className="divide-y-2 divide-edge/50">
          {data.fixtures.map((f) => {
            const row = (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 px-2 py-2 text-[13px] sm:gap-2 sm:px-3 sm:text-base">
                <span className="flex min-w-0 items-center justify-end gap-2 text-end"><span className={`truncate ${f.home.you ? "font-semibold text-pitch" : ""}`}>{f.home.name}</span><KitAvatar avatar={f.home.avatar} size={20} /></span>
                <span className="scoreboard w-11 text-center text-gold sm:w-14">{f.score ? `${f.score[0]}-${f.score[1]}` : "v"}</span>
                <span className="flex min-w-0 items-center gap-2"><KitAvatar avatar={f.away.avatar} size={20} /><span className={`truncate ${f.away.you ? "font-semibold text-pitch" : ""}`}>{f.away.name}</span></span>
              </div>
            );
            return <li key={f.index}>{f.score ? <Link href={`/manager/match?l=${data.id}&md=${f.md}&i=${f.index}`} className="block hover:bg-card-2">{row}</Link> : row}</li>;
          })}
        </ul>
      </div>
      <div className="card overflow-hidden"><LeagueTable rows={data.table} tier={data.tier} /></div>
    </div>
  );
}
