"use client";
import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/api";
import type { PartnerReport } from "@/server/partners";

const money = (minor: number, currency: string) => (minor / 100).toLocaleString(undefined, { style: "currency", currency });
const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/**
 * Partners: each creator's link (playrabona.app/?ref=…), the players it brought in, and every payment they made, with
 * what reached you after Paddle's fees and tax (the figure a revenue share is usually worked out on). Partners and
 * their discount codes are listed in src/lib/partners.ts; the codes themselves live in Paddle (Catalog → Discounts).
 */
export default function AdminPartnersPage() {
  const data = useApi<{ partners: PartnerReport[] }>("/api/admin/partners");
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
          A partner's link remembers the visitor for 90 days; their checkout then opens with the partner's discount applied, and every payment
          (renewals too) is credited here. "You got" is after Paddle's fees and tax. Refunded payments are listed but not counted.
        </p>
      </div>
      {data.data.partners.map((p) => (
        <section key={p.id} className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="pixel text-sm uppercase text-pitch">{p.name}</h2>
            <span className="chip">Discount code: {p.discountCode ?? "none"}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="border-2 border-edge bg-[#0b0822] px-2 py-1 text-sm">{p.link}</code>
            <button className="btn-ghost !px-3 !py-1.5 !text-[9px]" onClick={() => { navigator.clipboard.writeText(p.link).then(() => { setCopied(p.id); setTimeout(() => setCopied(null), 1500); }, () => {}); }}>
              {copied === p.id ? "Copied" : "Copy link"}
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Players brought in", String(p.players)], ["Paying now", String(p.subscribers)], ["Payments", String(p.payments)],
              ["You got", Object.entries(p.revenue).map(([c, r]) => money(r.earnings, c)).join(" · ") || "—"]].map(([l, v]) => (
              <div key={l} className="border-4 border-edge bg-[#0b0822] p-2 text-center">
                <p className="scoreboard text-xl text-gold">{v}</p>
                <p className="pixel text-[7px] uppercase text-dim">{l}</p>
              </div>
            ))}
          </div>
          {Object.entries(p.revenue).length > 0 && (
            <p className="mt-2 text-xs text-dim">Customers paid {Object.entries(p.revenue).map(([c, r]) => money(r.total, c)).join(" · ")} (discount applied, tax included).</p>
          )}
          <div className="mt-4 overflow-x-auto">
            {p.sales.length === 0 ? <p className="text-sm text-muted">No payments yet.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-dim"><th className="py-1">Date</th><th>Player</th><th>Type</th><th className="text-right">Paid</th><th className="text-right">You got</th></tr></thead>
                <tbody>
                  {p.sales.map((s, i) => (
                    <tr key={i} className={`border-t border-line ${s.refunded ? "text-dim line-through" : ""}`}>
                      <td className="py-1.5">{date(s.at)}</td><td>{s.player}</td><td>{s.refunded ? "Refunded" : s.renewal ? "Renewal" : "First payment"}</td>
                      <td className="text-right">{money(s.total, s.currency)}</td><td className="text-right">{s.earnings === null ? "—" : money(s.earnings, s.currency)}</td>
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
