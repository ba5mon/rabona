"use client";
import Link from "next/link";
import { ResetCountdown } from "@/components/Countdown";
import { KitAvatar } from "@/components/KitAvatar";
import { RarityChip } from "@/components/Rarity";
import { useApi } from "@/lib/api";
import { CATEGORY_LABELS, RARITY_TIERS, UNLIMITED_PRICE, type DailyInfo, type LeaderboardRow, type RarityId } from "@/lib/shared";

function yesterday(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

const EXAMPLE: { answer: string; rarity: RarityId | null; note: string }[] = [
  { answer: "Brazil", rarity: "common", note: "Everyone's first thought" },
  { answer: "Spain", rarity: "rare", note: "Correct, less obvious" },
  { answer: "Uruguay", rarity: "rare", note: "Two titles, often forgotten" },
  { answer: "Netherlands", rarity: null, note: "Three finals, zero wins" },
];

export default function Home() {
  const daily = useApi<DailyInfo>("/api/daily");
  const board = useApi<{ rows: LeaderboardRow[] }>("/api/leaderboard?period=daily");
  const d = daily.data;

  const cta = !d ? null : d.status === "completed"
    ? { href: "/results", label: "See your match report" }
    : d.status === "in_progress"
      ? { href: "/play", label: `Resume · ${d.answeredCount}/7 answered` }
      : { href: "/play", label: "Kick off today's seven" };

  return (
    <div className="space-y-14">
      <section className="grid items-center gap-8 md:grid-cols-[1.15fr_1fr]">
        <div className="anim-rise">
          <p className="chip mb-5 !text-pitch !border-pitch/30">Daily football quiz · Rare answers win</p>
          <h1 className="display text-[3.4rem] font-black uppercase leading-[0.88] sm:text-7xl">
            Name the one<br />nobody else<br /><span className="text-pitch">will.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-muted">
            Seven football questions. Everyone gets the same seven. A right answer scores; a right answer
            that nobody else thought of scores <span className="text-chalk font-semibold">ten times more</span>.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {cta ? <Link href={cta.href} className="btn-primary text-lg">{cta.label} →</Link> : <span className="btn-primary opacity-60">Loading…</span>}
            <Link href="/how-to-play" className="btn-ghost">How scoring works</Link>
          </div>
        </div>

        {/* Matchday ticket */}
        <div className="card relative overflow-hidden p-6 anim-rise" style={{ animationDelay: ".08s" }}>
          <div className="absolute -right-16 -top-16 size-48 rounded-full border border-line" aria-hidden />
          <div className="absolute -right-6 -top-6 size-24 rounded-full border border-line" aria-hidden />
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Matchday</p>
              <p className="display text-6xl font-black leading-none">#{d?.number ?? "—"}</p>
              <p className="mt-1 text-sm text-muted">{d ? new Date(`${d.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "…"}</p>
            </div>
            {d && d.streak > 0 && (
              <div className="text-right">
                <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Streak</p>
                <p className="display text-4xl font-black text-gold">{d.streak}🔥</p>
              </div>
            )}
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[.2em] text-muted">Today's line-up</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(d?.categories ?? Array(7).fill(null)).map((c, i) => (
              <span key={i} className="chip !text-chalk/80">{i + 1}. {c ? CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS] : "…"}</span>
            ))}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-dashed border-line-strong pt-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Next matchday in</p>
              {d ? <ResetCountdown resetAt={d.resetAt} className="text-2xl font-bold" /> : <span className="scoreboard text-2xl">--:--:--</span>}
              <p className="text-[.7rem] text-dim">Resets 00:00 UTC worldwide</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Real fans today</p>
              <p className="scoreboard text-2xl font-bold">{d?.realPlayersToday ?? "–"}</p>
              <p className="text-[.7rem] text-dim">Counted from actual submissions</p>
            </div>
          </div>
          {daily.error && <p className="mt-4 text-sm text-danger">{daily.error.message} <button className="underline" onClick={daily.reload}>Retry</button></p>}
        </div>
      </section>

      {/* Correctness vs rarity explainer */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Example question</p>
          <p className="display mt-1 text-2xl font-extrabold">Name a country that won the World Cup.</p>
          <ul className="mt-4 divide-y divide-line">
            {EXAMPLE.map((e) => (
              <li key={e.answer} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold">{e.answer}</p>
                  <p className="text-xs text-muted">{e.note}</p>
                </div>
                <RarityChip rarity={e.rarity} small />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-dim">Illustrative only: real tiers come from how often each answer is actually given.</p>
        </div>
        <div className="card p-6">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">The rarity ladder</p>
          <ol className="mt-3 space-y-2">
            {[...RARITY_TIERS].reverse().map((t) => (
              <li key={t.id} className="flex items-center gap-3">
                <span className="scoreboard w-12 text-right text-xl font-bold" style={{ color: t.color }}>{t.points}</span>
                <div className="h-2.5 rounded-full" style={{ width: `${t.points}%`, background: `linear-gradient(90deg, ${t.color}, ${t.color}55)` }} />
                <span className="whitespace-nowrap text-sm font-semibold">{t.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">Wrong answers score 0. Seven questions, a perfect day is <span className="scoreboard text-chalk">700</span>.</p>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="display text-2xl font-extrabold uppercase">Today's table</h2>
            <Link href="/leaderboard" className="text-sm font-semibold text-pitch hover:underline">Full tables →</Link>
          </div>
          {board.data && board.data.rows.length === 0 && (
            <p className="mt-4 text-muted">Nobody has finished today yet. Be the first name on the board.</p>
          )}
          <ol className="mt-3 divide-y divide-line">
            {board.data?.rows.slice(0, 5).map((r) => (
              <li key={r.playerId} className={`flex items-center gap-3 py-2.5 ${r.isYou ? "text-pitch" : ""}`}>
                <span className="scoreboard w-6 text-muted">{r.rank}</span>
                <KitAvatar avatar={r.avatar} size={30} />
                <span className="flex-1 truncate font-semibold">{r.name}{r.isYou && " (you)"}</span>
                <span className="scoreboard font-bold">{r.score}</span>
              </li>
            ))}
          </ol>
          {board.loading && <p className="mt-4 text-muted">Loading table…</p>}
          <p className="mt-3 text-xs text-dim">Real players only. Simulated baseline answers never appear on tables.</p>
        </div>
        <div className="card flex flex-col justify-between p-6">
          <div>
            <h2 className="display text-2xl font-extrabold uppercase">Yesterday's answers</h2>
            <p className="mt-2 text-muted">See yesterday's questions, the most common answers and the ones almost nobody found.</p>
          </div>
          {d && <Link href={`/results?date=${yesterday(d.date)}`} className="btn-ghost mt-5 self-start">Matchday #{d.number - 1} report →</Link>}
        </div>
      </section>

      <section className="card relative flex flex-wrap items-center justify-between gap-5 overflow-hidden p-6">
        <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-gold to-pitch" />
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-gold">RABONA Unlimited · {UNLIMITED_PRICE}/month</p>
          <h2 className="display mt-1 text-3xl font-extrabold uppercase">Can't wait until tomorrow?</h2>
          <p className="mt-1 max-w-lg text-muted">Endless sets of seven, any topic, any time. Unranked practice, so the daily tables stay fair.</p>
        </div>
        <Link href="/unlimited" className="btn-ghost">Explore Unlimited →</Link>
      </section>
    </div>
  );
}
