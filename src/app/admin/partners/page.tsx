"use client";
import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/api";
import { partnerKeyEnv } from "@/lib/partners";
import type { PartnerStats } from "@/server/partners";

const money = (minor: number, currency = "USD") => (minor / 100).toLocaleString(undefined, { style: "currency", currency });
const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const PLAN = { monthly: "Monthly", yearly: "Yearly", lifetime: "Founder's Pass" } as const;

/**
 * Partners: each creator's link (playrabona.app/?ref=…), what it brought in, and what each partner is owed (their share
 * of 85% of the full price: after the 10% discount and Paddle's 5%). Partners, their codes and shares are listed in
 * src/lib/partners.ts; the codes themselves live in Paddle (Catalog → Discounts).
 */
export default function AdminPartnersPage() {
  const data = useApi<{ partners: PartnerStats[] }>("/api/admin/partners");
  const [copied, setCopied] = useState<string | null>(null);
  if (data.error) return (
    <div className="card mx-auto max-w-md p-6 text-center">
      <p className="text-danger">{data.error.message}</p>
      <Link href="/login?callbackUrl=/admin/partners" className="btn-primary mt-5">Sign in</Link>
    </div>
  );
  if (!data.data) return <div className="card mx-auto h-60 max-w-3xl animate-pulse" />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="pixel text-lg uppercase text-gold">Partners</h1>
        <p className="mt-2 text-sm text-muted">
          A partner's link remembers the visitor for 90 days; their checkout opens with the partner's discount applied, and every payment
          (renewals too) is credited here. "Owed" is the partner's share of 85% of the full price ($4.25 monthly, $38.25 yearly, $25.50
          Founder's Pass). Refunded payments are listed but not counted.
        </p>
      </div>
      {data.data.partners.map((p) => (
        <section key={p.id} className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="pixel text-sm uppercase text-pitch">{p.name}</h2>
            <span className="chip">Code: {p.discountCode ?? "none"} · Share: {p.share ? `${Math.round(p.share * 100)}%` : "none"}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="border-2 border-edge bg-[#0b0822] px-2 py-1 text-sm">{p.link}</code>
            <button className="btn-ghost !px-3 !py-1.5 !text-[9px]" onClick={() => { navigator.clipboard.writeText(p.link).then(() => { setCopied(p.id); setTimeout(() => setCopied(null), 1500); }, () => {}); }}>
              {copied === p.id ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="mt-2 text-xs text-dim">Their own stats page: {p.link.replace(/\/\?ref=.*$/, "")}/partner/{p.id}?key=… (the key is {partnerKeyEnv(p.id)} on Render).</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[["Link visits", String(p.clicks)], ["Players brought in", String(p.players)], ["Paying now", String(p.subscribers)], ["Payments", String(p.payments)], ["Owed", money(p.owed)]].map(([l, v]) => (
              <div key={l} className="border-4 border-edge bg-[#0b0822] p-2 text-center">
                <p className="scoreboard text-xl text-gold">{v}</p>
                <p className="pixel text-[7px] uppercase text-dim">{l}</p>
              </div>
            ))}
          </div>
          {p.revenue && Object.keys(p.revenue).length > 0 && (
            <p className="mt-2 text-xs text-dim">
              Customers paid {Object.entries(p.revenue).map(([c, r]) => money(r.total, c)).join(" · ")} (discount applied, tax included);
              you got {Object.entries(p.revenue).map(([c, r]) => money(r.earnings, c)).join(" · ")} after Paddle's fees and tax.
            </p>
          )}
          {p.months.length > 0 && (
            <div className="mt-4">
              <p className="pixel mb-1 text-[8px] uppercase text-dim">Owed by month</p>
              {p.months.map((m) => (
                <p key={m.month} className="text-sm">{new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}: <b>{money(m.owed)}</b> <span className="text-dim">({m.payments} payments)</span></p>
              ))}
            </div>
          )}
          <div className="mt-4 overflow-x-auto">
            {p.sales.length === 0 ? <p className="text-sm text-muted">No payments yet.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-dim"><th className="py-1">Date</th><th>Player</th><th>Plan</th><th>Type</th><th className="text-right">Paid</th><th className="text-right">You got</th><th className="text-right">Owed</th></tr></thead>
                <tbody>
                  {p.sales.map((s, i) => (
                    <tr key={i} className={`border-t border-line ${s.refunded ? "text-dim line-through" : ""}`}>
                      <td className="py-1.5">{date(s.at)}</td><td>{s.player}</td><td>{s.plan ? PLAN[s.plan] : "—"}</td>
                      <td>{s.refunded ? "Refunded" : s.renewal ? "Renewal" : "First payment"}</td>
                      <td className="text-right">{money(s.total, s.currency)}</td><td className="text-right">{s.earnings === null ? "—" : money(s.earnings, s.currency)}</td>
                      <td className="text-right">{money(s.share)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
