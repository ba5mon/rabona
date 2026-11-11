"use client";
import { Suspense, use, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApi } from "@/lib/api";
import type { PartnerStats } from "@/server/partners";

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const date = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const month = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const PLAN = { monthly: "Monthly", yearly: "Yearly", lifetime: "Founder's Pass" } as const;

/**
 * A partner's own stats page: playrabona.app/partner/<id>?key=<secret> (src/lib/partners.ts). Their link, visits,
 * players and payments (no player names), and what they've earned: their share of 85% of each payment's full price.
 */
export default function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense fallback={<div className="card mx-auto h-72 max-w-2xl animate-pulse" />}><Stats id={id} /></Suspense>;
}

function Stats({ id }: { id: string }) {
  const key = useSearchParams().get("key") ?? "";
  const data = useApi<PartnerStats>(`/api/partner?id=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}`);
  const [copied, setCopied] = useState(false);
  if (data.error) return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <p className="pixel text-sm uppercase text-danger">Page not found</p>
      <p className="mt-3 text-muted">{data.error.message}</p>
    </div>
  );
  const p = data.data;
  if (!p) return <div className="card mx-auto h-72 max-w-2xl animate-pulse" />;
  const pct = p.share ? Math.round(p.share * 100) : 0;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card p-6 text-center anim-rise">
        <p className="pixel text-[10px] uppercase text-cyan">RABONA partner</p>
        <h1 className="pixel mt-3 text-xl uppercase text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}>{p.name}</h1>
        <div className="mx-auto mt-5 w-fit border-4 border-edge bg-[#0b0822] px-6 py-3">
          <p className="pixel text-[9px] uppercase text-dim">You've earned</p>
          <p className="scoreboard mt-1 text-5xl leading-none text-gold">{money(p.owed)}</p>
          {p.months[0] && <p className="mt-2 text-sm text-muted">{month(p.months[0].month)}: {money(p.months[0].owed)}</p>}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[["Link visits", p.clicks], ["Players", p.players], ["Paying now", p.subscribers], ["Payments", p.payments]].map(([l, v]) => (
            <div key={l} className="border-4 border-edge bg-[#0b0822] py-2">
              <p className="scoreboard text-3xl leading-none text-pitch">{v}</p>
              <p className="pixel text-[7px] uppercase text-dim">{l}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <p className="pixel text-[9px] uppercase text-dim">Your link</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="border-2 border-edge bg-[#0b0822] px-2 py-1 text-sm">{p.link}</code>
          <button className="btn-ghost !px-3 !py-1.5 !text-[9px]" onClick={() => { navigator.clipboard.writeText(p.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); }}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-3 text-sm text-muted">
          Anyone who opens it gets {p.discountCode ? <><b className="text-chalk">10% off</b> RABONA Unlimited automatically (code <b className="text-chalk">{p.discountCode}</b>)</> : "tracked as yours"} and counts as yours for 90 days.
          {pct > 0 && <> You earn <b className="text-chalk">{pct}%</b> of every payment after the discount and Paddle's fee: <b className="text-chalk">{money(425 * p.share!)}</b> a month, <b className="text-chalk">{money(3825 * p.share!)}</b> a year, <b className="text-chalk">{money(2550 * p.share!)}</b> per Founder's Pass, renewals included.</>}
        </p>
      </div>

      {p.months.length > 0 && (
        <div className="card p-5">
          <p className="pixel text-[9px] uppercase text-dim">By month</p>
          <div className="mt-2 grid gap-1">
            {p.months.map((m) => (
              <div key={m.month} className="flex justify-between border-b border-line py-1.5 last:border-0">
                <span>{month(m.month)} <span className="text-dim">· {m.payments} payment{m.payments === 1 ? "" : "s"}</span></span>
                <span className="scoreboard text-gold">{money(m.owed)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-5">
        <p className="pixel text-[9px] uppercase text-dim">Payments</p>
        {p.sales.length === 0 ? <p className="mt-2 text-muted">No payments yet. They'll show up here as soon as someone subscribes through your link.</p> : (
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-dim"><th className="py-1">Date</th><th>Plan</th><th>Type</th><th className="text-right">You earn</th></tr></thead>
            <tbody>
              {p.sales.map((s, i) => (
                <tr key={i} className={`border-t border-line ${s.refunded ? "text-dim line-through" : ""}`}>
                  <td className="py-1.5">{date(s.at)}</td><td>{s.plan ? PLAN[s.plan] : "—"}</td>
                  <td>{s.refunded ? "Refunded" : s.renewal ? "Renewal" : "New"}</td><td className="text-right">{money(s.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-center text-xs text-dim">Keep this page's link private: it's your own.</p>
    </div>
  );
}
