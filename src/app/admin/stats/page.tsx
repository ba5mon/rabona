"use client";
import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/api";
import type { AdminStats, DayStat } from "@/server/stats";

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[.7rem] font-bold uppercase tracking-[.18em] text-muted">{label}</p>
      <p className="scoreboard mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-dim">{sub}</p>}
    </div>
  );
}

export default function AdminStatsPage() {
  const { data, error, loading, reload } = useApi<AdminStats>("/api/admin/stats");

  if (error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{error.message}</p>
        <Link href="/login?callbackUrl=/admin/stats" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  if (loading && !data) return <div className="card h-72 animate-pulse" />;
  if (!data) return null;
  const { windows: w, totals: t, subscribers: s } = data;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}% finished` : "no games yet");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Stats</h1>
          <p className="mt-1 text-muted">Counted from RABONA&apos;s own data, in UTC days. Visitor numbers are in Cloudflare Web Analytics.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/questions" className="btn-ghost !py-2 text-sm">Questions</Link>
          <button className="btn-ghost !py-2 text-sm" onClick={reload}>Refresh</button>
        </div>
      </div>

      <section>
        <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-muted">Players</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile label="Today" value={w.today.started} sub={pct(w.today.finished, w.today.started)} />
          <Tile label="Last 7 days" value={w.week.started} sub={pct(w.week.finished, w.week.started)} />
          <Tile label="Last 30 days" value={w.month.started} sub={pct(w.month.finished, w.month.started)} />
        </div>
      </section>

      <DailyChart series={data.series} />

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-muted">All time</p>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Ever played" value={t.everPlayed} sub={`${t.profiles} profiles created`} />
            <Tile label="Google accounts" value={t.signedIn} sub={t.profiles ? `${Math.round((t.signedIn / t.profiles) * 100)}% of profiles` : undefined} />
            <Tile label="Active streaks" value={t.activeStreaks} sub="2+ days in a row" />
            <Tile label="Played Unlimited" value={t.unlimitedPlayers} />
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-muted">Unlimited subscribers</p>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Monthly" value={s.monthly} sub="$5 / month" />
            <Tile label="Yearly" value={s.yearly} sub="$45 / year" />
            <Tile label="Cancelling" value={s.cancelling} sub="active until period end" />
            <Tile label="Cancelled" value={s.cancelledLast30} sub="last 30 days" />
          </div>
          <p className="mt-2 text-xs text-dim">Test subscriptions aren&apos;t counted. Revenue is in the Paddle dashboard.</p>
        </div>
      </section>
    </div>
  );
}

/** Players per day for the last 30 days: one series (bars), hover or focus a bar for the day's detail. */
function DailyChart({ series }: { series: DayStat[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...series.map((d) => d.active), 1);
  const top = niceMax(max);
  const shown = hover !== null ? series[hover] : null;

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Players per day · last 30 days</p>
        <p className="min-h-5 text-sm text-muted" aria-live="polite">
          {shown ? (
            <><b className="text-chalk">{fmtDay(shown.date)}</b> · {shown.active} played · {shown.finished} finished · {shown.firstTime} new</>
          ) : "Hover a bar for the day"}
        </p>
      </div>
      <div className="relative mt-4 h-44">
        {/* recessive grid: top and middle */}
        {[1, 0.5].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${f * 100}%` }}>
            <span className="scoreboard absolute -top-2.5 left-0 bg-card px-1 text-[10px] text-dim">{Math.round(top * f)}</span>
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-line-strong" />
        <div className="absolute inset-0 flex items-end gap-[2px] pl-8">
          {series.map((d, i) => (
            <button key={d.date} type="button" className="group relative flex h-full flex-1 items-end focus:outline-none"
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              aria-label={`${fmtDay(d.date)}: ${d.active} played, ${d.finished} finished, ${d.firstTime} new`}>
              <span className={`block w-full rounded-t-[4px] ${hover === i ? "bg-pitch" : "bg-[#2f9e2a]"}`}
                style={{ height: d.active ? `max(${(d.active / top) * 100}%, 3px)` : 0 }} />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-8 text-[10px] text-dim">
        <span>{fmtDay(series[0].date)}</span><span>{fmtDay(series[series.length - 1].date)}</span>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted hover:text-chalk">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs uppercase text-dim"><tr><th className="py-1">Day</th><th>Played</th><th>Finished</th><th>New</th></tr></thead>
          <tbody className="scoreboard">
            {[...series].reverse().map((d) => (
              <tr key={d.date} className="border-t border-line"><td className="py-1">{fmtDay(d.date)}</td><td>{d.active}</td><td>{d.finished}</td><td>{d.firstTime}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** Round the axis top up to 1, 2 or 5 × a power of ten, so gridline labels are clean numbers. */
function niceMax(n: number) {
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 5, 10].find((m) => m * p >= n) ?? 10) * p;
}
