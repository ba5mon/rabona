"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { GameRunner } from "@/components/game/GameRunner";
import { openPaddleCheckout } from "@/components/PaddleCheckout";
import { api, useApi } from "@/lib/api";
import { useAccount } from "@/lib/account";
import { FOUNDER, PLANS, type CheckoutPlan, type UnlimitedInfo, type VoucherInfo } from "@/lib/shared";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";
import { useLang, useT } from "@/components/I18n";

export default function UnlimitedPage() {
  return (
    <Suspense fallback={<div className="card card-solid mx-auto h-72 max-w-2xl animate-pulse" />}>
      <Unlimited />
    </Suspense>
  );
}

const PERKS = [
  ["infinity", "Endless sets of seven", "Play as many as you like, any time, not just once a day."],
  ["target", "Pick your topic", "Drill one category (Transfers, Stadiums, Managers…) or go mixed."],
  ["ball", "The full pitch experience", "Same 25-second clock, rarity reel and long-ball scoring."],
  ["cone", "Pure practice", "Unranked: leaderboards stay daily-only and fair for everyone."],
  ["noads", "No ads", "No ads anywhere on RABONA while your Unlimited is active."],
];

function Unlimited() {
  const sp = useSearchParams();
  const router = useRouter();
  const account = useAccount();
  const info = useApi<UnlimitedInfo>("/api/unlimited");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [picked, setPicked] = useState<CheckoutPlan | null>(null);
  const checkout = sp.get("checkout");
  const yearlyOn = !!account.data?.billing.yearly;
  // Yearly is pre-selected when it's offered (it's the better deal); the player can switch.
  const founder = account.data?.billing.founder;
  const founderOn = !!founder?.enabled && founder.left > 0;
  const fallback: CheckoutPlan = sp.get("founder") === "1" && founderOn ? "lifetime" : yearlyOn ? "yearly" : "monthly";
  const plan: CheckoutPlan = picked === "lifetime" && !founderOn ? (yearlyOn ? "yearly" : "monthly") : picked ?? fallback;

  async function subscribe() {
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ url: string } | { paddle: { priceId: string; email: string | null; customData: { playerId: string } } }>(
        "/api/billing/checkout",
        { method: "POST", json: { plan } },
      );
      if ("url" in res) {
        window.location.href = res.url; // already subscribed, or local test subscription
        return;
      }
      // Paddle's secure overlay checkout. Resolves with the transaction id once paid, null if closed.
      const txn = await openPaddleCheckout(res.paddle);
      if (!txn) {
        setBusy(false);
        return;
      }
      // Confirm straight away so access is instant (the webhook may lag a few seconds).
      setConfirming(true);
      await api("/api/billing/sync", { method: "POST", json: { transactionId: txn } }).catch(() => null);
      info.reload();
      account.reload();
      router.replace("/unlimited?checkout=success");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (info.loading && !info.data) return <div className="card card-solid mx-auto h-72 max-w-2xl animate-pulse" />;
  if (info.error) return <p className="text-danger">{info.error.message} <button className="underline" onClick={info.reload}><T>{"Retry"}</T></button></p>;
  const u = info.data!;

  const a = account.data;
  // Subscribers normally go straight to the game; ?founder=1 (from the profile) shows the Founder's Pass to them.
  const wantsFounder = sp.get("founder") === "1" && founderOn && !a?.lifetime;
  if (u.subscribed && !wantsFounder) return <GameRunner key="unlimited" mode="unlimited" unlimited={u} />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {a?.subscription?.paymentFailed && !a.subscription.active && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          <T>{"Your Unlimited renewal payment failed, so access is paused."}</T> <Link href="/profile" className="font-semibold underline"><T>{"Update your payment method"}</T></Link> <T>{"to resume."}</T>
        </p>
      )}
      {checkout === "cancelled" && <p className="rounded-xl border border-line-strong px-4 py-3 text-sm text-muted"><T>{"Checkout cancelled. You haven't been charged."}</T></p>}
      <section className="card relative overflow-hidden p-7 text-center sm:p-10">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pitch via-gold to-pitch" />
        <p className="chip !border-gold/40 !text-gold"><T>{"RABONA Unlimited"}</T></p>
        <h1 className="pixel mt-4 text-xl uppercase leading-relaxed sm:text-2xl"><T>{"One a day"}</T><br /><T>{"not enough?"}</T></h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted">
          <T>{"Unlimited, unranked football trivia whenever you want. The daily matchday stays free for everyone."}</T>
        </p>
        <div className={`mx-auto mt-7 grid gap-3 ${yearlyOn ? "max-w-md grid-cols-2" : "max-w-[14rem] grid-cols-1"}`} role="radiogroup" aria-label="Choose a plan">
          {(yearlyOn ? (["monthly", "yearly"] as const) : (["monthly"] as const)).map((id) => {
            const p = PLANS[id];
            const on = plan === id;
            return (
              <button key={id} role="radio" aria-checked={on} onClick={() => setPicked(id)}
                className={`relative border-4 px-3 pb-3 pt-5 text-center ${on ? "border-pitch bg-pitch/10" : "border-edge bg-[#0b0822] hover:border-line-strong"}`}>
                {p.save && (
                  <span className="pixel absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap border-2 border-edge bg-gold px-1.5 py-1 text-[8px] text-edge">
                    <T>{"Save"}</T> {p.save}
                  </span>
                )}
                <span className={`pixel block text-[9px] uppercase ${on ? "text-pitch" : "text-muted"}`}>{id === "yearly" ? <T>{"Yearly"}</T> : <T>{"Monthly"}</T>}</span>
                <span className="mt-1 block"><span className="scoreboard text-5xl leading-none">{p.price}</span><span className="text-muted"> /<T>{p.per}</T></span></span>
                <span className="mt-1 block text-xs text-dim">{id === "yearly" ? <T vars={{ p: p.perMonth }}>{"{p}/month, billed yearly"}</T> : <T>{"billed monthly"}</T>}</span>
              </button>
            );
          })}
        </div>
        {founderOn && (
          <button role="radio" aria-checked={plan === "lifetime"} onClick={() => setPicked("lifetime")}
            className={`relative mx-auto mt-3 block w-full max-w-md border-4 px-4 pb-3 pt-5 text-center ${plan === "lifetime" ? "border-gold bg-gold/10" : "border-edge bg-[#0b0822] hover:border-line-strong"}`}>
            <span className="pixel absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap border-2 border-edge bg-pink px-1.5 py-1 text-[8px] text-edge">
              <T>{"Only"}</T> {founder!.left} <T>{"of"}</T> {FOUNDER.limit} <T>{"left"}</T>
            </span>
            <span className={`pixel block text-[9px] uppercase ${plan === "lifetime" ? "text-gold" : "text-muted"}`}><T>{"Founder's Pass · lifetime"}</T></span>
            <span className="mt-1 block"><span className="scoreboard text-5xl leading-none">{FOUNDER.price}</span><span className="text-muted"> <T>{"once"}</T></span></span>
            <span className="mt-1 block text-xs text-dim"><T>{"One payment, Unlimited for life. For the first"}</T> {FOUNDER.limit} <T>{"only."}</T></span>
          </button>
        )}
        <p className="mt-4 text-xs text-dim">
          {plan === "lifetime"
            ? <><T>{"One payment, no renewals: Unlimited for as long as RABONA runs. 14-day money-back guarantee. Billed in USD."}</T> </>
            : <><T>{PLANS[plan].per === "year" ? "Renews every year until cancelled." : "Renews every month until cancelled."}</T> <T>{"Cancel any time. 14-day money-back guarantee. Billed in USD."}</T> </>}
          <T>{"See the"}</T> <Link href="/terms" className="underline"><T>{"Terms"}</T></Link> <T>{"and"}</T> <Link href="/refunds" className="underline"><T>{"Refund Policy"}</T></Link>.
        </p>

        <div className="mt-7">
          {!a ? (
            <span className="btn-primary opacity-60"><T>{"Loading…"}</T></span>
          ) : !a.signedIn ? (
            <>
              <Link href="/login?callbackUrl=/unlimited" className="btn-primary text-lg"><T>{"Sign in to subscribe →"}</T></Link>
              <p className="mt-2 text-xs text-dim"><T>{"Your subscription is tied to your Google account."}</T></p>
            </>
          ) : (
            <>
              <button className="btn-primary text-lg" onClick={subscribe} disabled={busy}>
                {confirming ? (plan === "lifetime" ? <T>{"Activating your Founder's Pass…"}</T> : <T>{"Activating your subscription…"}</T>)
                  : busy ? <T>{"Opening secure checkout…"}</T>
                  : plan === "lifetime" ? `Get the Founder's Pass for ${FOUNDER.price} →` : `Subscribe for ${PLANS[plan].price}/${PLANS[plan].per} →`}
              </button>
              {a.billing.paddle && <p className="mt-2 text-xs text-dim"><T>{"Secure checkout by Paddle, our reseller and merchant of record. Cancel any time from your profile."}</T></p>}
              {a.billing.test && (
                <p className="mx-auto mt-3 max-w-sm rounded-xl border border-dashed border-gold/40 px-3 py-2 text-xs text-gold">
                  <T>{"Test mode: Paddle isn't configured, so this activates a no-charge test subscription on this local server."}</T>
                </p>
              )}
              {!a.billing.paddle && !a.billing.test && <p className="mt-2 text-xs text-danger"><T>{"Payments aren't configured on this server yet."}</T></p>}
            </>
          )}
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
        </div>
      </section>

      <RedeemVoucher signedIn={!!a?.signedIn} onRedeemed={() => { info.reload(); account.reload(); }} />

      <section className="grid gap-3 sm:grid-cols-2">
        {PERKS.map(([icon, title, body]) => (
          <div key={title} className="card p-5 sm:last:odd:col-span-2">
            <p className="text-gold"><PixelIcon name={icon} size={24} /></p>
            <p className="pixel mt-2 text-[11px] uppercase leading-relaxed"><T>{title}</T></p>
            <p className="mt-1 text-sm text-muted"><T>{body}</T></p>
          </div>
        ))}
      </section>
      <p className="text-center text-xs text-dim">
        <T>{"Why unranked? Daily tables compare everyone on the same seven questions. Unlimited is practice, so it never affects rankings, streaks or daily stats."}</T>
      </p>
    </div>
  );
}

/** "Redeem a voucher": a code gives free Unlimited time, no payment. Each code works once. */
function RedeemVoucher({ signedIn, onRedeemed }: { signedIn: boolean; onRedeemed: () => void }) {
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
        <Link href="/login?callbackUrl=/unlimited" className="btn-ghost mt-3 !py-2 text-sm"><T>{"Sign in to redeem a voucher"}</T></Link>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}>{msg.text}</p>}
    </section>
  );
}
