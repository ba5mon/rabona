"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { VoucherInfo } from "@/lib/shared";
import { T } from "@/components/T";
import { useLang, useT } from "@/components/I18n";

/** "Redeem a voucher": a code gives free Unlimited time, no payment. Each code works once. */
export function RedeemVoucher({ signedIn, onRedeemed, back = "/unlimited" }: { signedIn: boolean; onRedeemed: () => void; back?: string }) {
  const tr = useT();
  const { locale } = useLang();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<VoucherInfo>("/api/vouchers/redeem", { method: "POST", json: { code } });
      const until = new Date(r.until).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
      setMsg({ ok: true, text: tr("Voucher redeemed: Unlimited is yours until {date}. Kick off!", { date: until }) });
      setCode("");
      onRedeemed();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card p-5">
      <p className="pixel text-[10px] uppercase leading-relaxed text-gold"><T>{"Redeem a voucher"}</T></p>
      <p className="mt-1 text-sm text-muted"><T>{"Got a RABONA voucher code? It unlocks Unlimited for free until its end date. No card needed."}</T></p>
      {signedIn ? (
        <form onSubmit={redeem} className="mt-3 flex flex-wrap gap-2">
          <input className="input-pitch !w-60 !py-2 font-mono !text-2xl uppercase tracking-wider" placeholder="RAB-XXXX-XXXX" value={code} maxLength={20}
            onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Voucher code" autoComplete="off" />
          <button className="btn-primary !py-2" disabled={busy || code.replace(/[^A-Z0-9]/gi, "").length < 8}>{busy ? <T>{"Checking…"}</T> : <T>{"Redeem"}</T>}</button>
        </form>
      ) : (
        <Link href={`/login?callbackUrl=${encodeURIComponent(back)}`} className="btn-ghost mt-3 !py-2 text-sm"><T>{"Sign in to redeem a voucher"}</T></Link>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}>{msg.text}</p>}
    </section>
  );
}
