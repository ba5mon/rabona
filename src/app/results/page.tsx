"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ResetCountdown } from "@/components/Countdown";
import { RarityChip, RarityStrip } from "@/components/Rarity";
import { useApi } from "@/lib/api";
import { shareImage, shareText } from "@/lib/share";
import { Reminders } from "@/components/Reminders";
import { CATEGORY_LABELS, MAX_SCORE, RARITY_TIERS, TIER_BY_ID, type ResultsPayload } from "@/lib/shared";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";
import { Banner320, NativeAd } from "@/components/Adsterra";

const shift = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="card h-72 animate-pulse" />}>
      <Results />
    </Suspense>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[.7rem] font-bold uppercase tracking-[.18em] text-muted">{label}</p>
      <p className="scoreboard mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-dim">{sub}</p>}
    </div>
  );
}

function Results() {
  const sp = useSearchParams();
  const date = sp.get("date");
  const { data: r, error, loading, reload } = useApi<ResultsPayload>(`/api/results${date ? `?date=${date}` : ""}`);
  const [toast, setToast] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(new Date().toISOString().slice(0, 10)), []);

  const breakdown = useMemo(() => {
    if (!r) return [];
    const counts = new Map<string, number>();
    r.questions.forEach((q) => counts.set(q.rarity ?? "miss", (counts.get(q.rarity ?? "miss") ?? 0) + 1));
    return [...RARITY_TIERS.map((t) => ({ id: t.id, label: t.label, color: t.color })), { id: "miss", label: "Miss", color: "#ff5a52" }]
      .map((t) => ({ ...t, n: counts.get(t.id) ?? 0 }));
  }, [r]);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2200); };

  async function share() {
    if (!r) return;
    const text = shareText(r, window.location.origin);
    try {
      const blob = await shareImage(r);
      const file = new File([blob], `rabona-${r.number}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    await copy();
  }
  async function copy() {
    if (!r) return;
    try {
      await navigator.clipboard.writeText(shareText(r, window.location.origin));
      flash("Result copied. Paste it into WhatsApp, X or Discord.");
    } catch {
      flash("Couldn't access the clipboard.");
    }
  }
  async function download() {
    if (!r) return;
    const url = URL.createObjectURL(await shareImage(r));
    const a = document.createElement("a");
    a.href = url; a.download = `rabona-${r.number}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading && !r) return <div className="card h-72 animate-pulse" />;
  if (error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-base uppercase leading-relaxed text-danger">{error.status === 403 ? <T>{"Not so fast"}</T> : <T>{"No report"}</T>}</p>
        <p className="mt-2 text-muted">{error.message}</p>
        <div className="mt-6 flex justify-center gap-3">
          {error.status === 403 ? <Link className="btn-primary" href="/play"><T>{"Play today's seven"}</T></Link> : <button className="btn-primary" onClick={reload}><T>{"Retry"}</T></button>}
          <Link className="btn-ghost" href="/"><T>{"Home"}</T></Link>
        </div>
      </div>
    );
  }
  if (!r) return null;

  const pct = r.total / MAX_SCORE;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-sm">
        <Link href={`/results?date=${shift(r.date, -1)}`} className="text-muted hover:text-chalk">← #{r.number - 1}</Link>
        <span className="chip">{r.isToday ? <T>{"Today · live"}</T> : r.date}</span>
        {!r.isToday && today && shift(r.date, 1) <= today
          ? <Link href={shift(r.date, 1) === today ? "/results" : `/results?date=${shift(r.date, 1)}`} className="text-muted hover:text-chalk">#{r.number + 1} →</Link>
          : <span className="w-10" />}
      </div>

      {/* Scoreboard */}
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, var(--pitch) ${pct * 100}%, rgba(255,255,255,.06) ${pct * 100}%)` }} />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="pixel text-[10px] uppercase text-cyan"><T>{"Match report · Matchday #"}</T>{r.number}</p>
            {r.played ? (
              <p className="scoreboard mt-2 text-8xl leading-none text-gold anim-pop sm:text-9xl">
                {r.total}<span className="text-3xl text-dim">/{MAX_SCORE}</span>
              </p>
            ) : (
              <p className="pixel mt-2 text-lg uppercase leading-relaxed"><T>{"You didn't play this one"}</T></p>
            )}
            {r.played && <div className="mt-4"><RarityStrip items={r.questions.map((q) => q.rarity ?? "wrong")} size={22} /></div>}
          </div>
          {r.played && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={share}><T>{"Share result"}</T></button>
              <button className="btn-ghost" onClick={copy}><T>{"Copy text"}</T></button>
              <button className="btn-ghost" onClick={download}><T>{"Save image"}</T></button>
            </div>
          )}
        </div>
        {r.isToday && (
          <p className="mt-5 text-sm text-muted">
            <T>{"Scores are live and settle at the reset in"}</T> <ResetCountdown resetAt={new Date(Date.parse(`${shift(r.date, 1)}T00:00:00Z`)).toISOString()} className="text-chalk" />.
          </p>
        )}
      </section>

      {r.isToday && r.played && <Reminders compact />}

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Rank" value={r.stats.rank ? `#${r.stats.rank}` : "—"} sub={`of ${r.stats.realPlayers} real player${r.stats.realPlayers === 1 ? "" : "s"}`} />
        <Stat label="Average" value={r.stats.averageScore ?? "—"} sub="real players" />
        <Stat label="Highest" value={r.stats.highestScore ?? "—"} sub="real players" />
        <Stat label="Correct" value={r.played ? `${r.questions.filter((q) => q.correct).length}/7` : "—"} />
        <Stat label="Streak" value={<>{r.streak}<span style={{ color: "#ff9f1c" }}><PixelIcon name="flame" size={12} /></span></>} sub="days in a row" />
        <Stat label="Personal best" value={r.personalBest ?? "—"} />
      </section>

      <Banner320 />

      {r.played && (
        <section className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Rarity breakdown"}</T></p>
          <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-white/5">
            {breakdown.filter((b) => b.n).map((b) => (
              <div key={b.id} style={{ width: `${(b.n / 7) * 100}%`, background: b.color }} title={`${b.label}: ${b.n}`} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {breakdown.map((b) => (
              <span key={b.id} className={b.n ? "" : "text-dim"}><span className="inline-block size-2 rounded-full mr-1.5" style={{ background: b.color }} /><T>{b.label}</T> <span className="scoreboard">{b.n}</span></span>
            ))}
          </div>
        </section>
      )}

      {/* Per-question report */}
      <section className="space-y-3">
        {r.questions.map((q) => {
          const maxShare = Math.max(...q.topAnswers.map((a) => a.share), 0.01);
          return (
            <article key={q.index} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-[.16em] text-muted">
                    Q{q.index + 1} · <T>{CATEGORY_LABELS[q.category]}</T>
                    <Link href={`/report?date=${r.date}&q=${q.index}`} className="ml-2 font-normal normal-case tracking-normal text-dim underline hover:text-chalk"><T>{"Report"}</T></Link>
                  </p>
                  <p className="display mt-1 text-xl font-extrabold leading-tight">{q.text}</p>
                </div>
                {r.played && (
                  <div className="text-right">
                    <RarityChip rarity={q.rarity} />
                    <p className="scoreboard mt-1 text-2xl font-bold" style={{ color: q.rarity ? TIER_BY_ID[q.rarity].color : "var(--danger)" }}>+{q.points}</p>
                  </div>
                )}
              </div>
              {r.played && (
                <p className="mt-2 text-sm">
                  <span className="text-muted"><T>{"Your answer:"}</T> </span>
                  <span className={q.correct ? "font-semibold" : "font-semibold text-danger line-through decoration-1"}>{q.submitted || (q.timedOut ? <T>{"— (time ran out)"}</T> : "—")}</span>
                  {q.correct && q.matched && q.matched.toLowerCase() !== (q.submitted ?? "").toLowerCase() && <span className="text-muted"> → {q.matched}</span>}
                </p>
              )}
              <div className="mt-4">
                <p className="mb-2 text-[.7rem] font-bold uppercase tracking-[.16em] text-dim">
                  <T>{"What players answered ·"}</T> {q.realValidCount} <T>{"correct answer"}</T>{q.realValidCount === 1 ? "" : "s"} · {q.validAnswerPool} <T>{"accepted answers exist"}</T>
                </p>
                <ul className="space-y-1.5">
                  {q.topAnswers.map((a) => (
                    <li key={a.answer} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[12rem_1fr_4.5rem]">
                      <span className={`truncate ${a.answer === q.matched ? "font-bold text-pitch" : ""}`}>{a.answer}</span>
                      <span className="relative h-2.5 rounded-full bg-white/5">
                        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(a.share / maxShare) * 100}%`, background: TIER_BY_ID[a.rarity].color }} />
                      </span>
                      <span className="scoreboard whitespace-nowrap text-right text-xs text-muted">
                        {(a.share * 100).toFixed(1)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {(q.rarestGiven || q.deepCuts !== undefined) && (
                <div className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
                  {q.rarestGiven && (
                    <p>
                      <span className="text-[.7rem] font-bold uppercase tracking-[.16em] text-dim"><T>{"Rarest answer"}</T> {r.isToday ? <T>{"today"}</T> : <T>{"that day"}</T>} · </span>
                      <span className={`font-semibold ${q.rarestGiven.answer === q.matched ? "text-pitch" : ""}`}>{q.rarestGiven.answer}</span>{" "}
                      <RarityChip rarity={q.rarestGiven.rarity} small />{" "}
                      <span className="text-xs text-muted">
                        {q.rarestGiven.answer === q.matched
                          ? q.rarestGiven.real === 1 ? <T>{"That was you!"}</T> : `You and ${q.rarestGiven.real - 1} other${q.rarestGiven.real === 2 ? "" : "s"} found it`
                          : q.rarestGiven.real === 1 ? <T>{"one player found it"}</T> : `${q.rarestGiven.real} players found it`}
                      </span>
                    </p>
                  )}
                  {q.deepCuts === null ? (
                    <p className="text-xs text-dim"><PixelIcon name="lock" size={10} /> <T>{"Deep cuts nobody found unlock after the reset at 00:00 UTC."}</T></p>
                  ) : q.deepCuts.length > 0 && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[.7rem] font-bold uppercase tracking-[.16em] text-dim"><T>{"Deep cuts nobody found ·"}</T> </span>
                      {q.deepCuts.map((c) => (
                        <span key={c.answer} className="inline-flex items-center gap-1.5">
                          <span className="font-semibold">{c.answer}</span><RarityChip rarity={c.rarity} small />
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <NativeAd />

      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link href="/leaderboard" className="btn-ghost"><T>{"Leaderboards"}</T></Link>
        <Link href="/profile" className="btn-ghost"><T>{"Your stats"}</T></Link>
      </div>
      <p className="text-center text-sm text-dim">
        <T>{"Enjoying RABONA?"}</T> <Link href="/support" className="underline hover:text-chalk"><T>{"Support the game"}</T></Link>
      </p>

      {toast && <div className="fixed inset-x-0 bottom-24 z-40 mx-auto w-fit rounded-full bg-chalk px-5 py-2.5 text-sm font-semibold text-bg shadow-xl anim-rise sm:bottom-10">{toast}</div>}
    </div>
  );
}
