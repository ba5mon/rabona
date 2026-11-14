"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useApi } from "@/lib/api";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";
import { Replay, type MatchData } from "@/components/manager/Replay";
import { leagueName } from "@/components/manager/LeagueTable";

/** One league match, replayed from kick-off (?l=<league>&md=<matchday>&i=<match>). */
export default function MatchPage() {
  return <Suspense fallback={<div className="card mx-auto h-72 max-w-3xl animate-pulse" />}><Match /></Suspense>;
}

function Match() {
  const tr = useT();
  const q = useSearchParams();
  const l = q.get("l") ?? "";
  const { data, error } = useApi<MatchData>(`/api/manager?match=${encodeURIComponent(l)}&md=${q.get("md")}&i=${q.get("i")}`);
  if (error) return <p className="card mx-auto max-w-md p-6 text-center text-danger">{error.message}</p>;
  if (!data) return <div className="card mx-auto h-72 max-w-3xl animate-pulse" />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href={`/manager/league?id=${l}`} className="pixel text-[9px] uppercase text-cyan underline">◄ {leagueName(data.league.tier, data.league.n, tr)}</Link>
        <p className="mt-2 text-muted"><T>{"Matchday"}</T> {data.md}</p>
      </div>
      <Replay m={data} />
    </div>
  );
}
