"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { GameRunner } from "@/components/game/GameRunner";
import { StripeCheckoutForm } from "@/components/StripeCheckoutForm";
import { api, useApi } from "@/lib/api";
import { useAccount } from "@/lib/account";
import { UNLIMITED_PRICE, type UnlimitedInfo } from "@/lib/shared";

export default function UnlimitedPage() {
  return (
    <Suspense fallback={<div className="card card-solid mx-auto h-72 max-w-2xl animate-pulse" />}>
      <Unlimited />
    </Suspense>
  );
}

const PERKS = [
  ["∞", "Endless sets of seven", "Play as many as you like, any time, not just once a day."],
  ["🎯", "Pick your topic", "Drill one category (Transfers, Stadiums, Managers…) or go mixed."],
  ["⚽", "The full pitch experience", "Same 25-second clock, rarity reel and long-ball scoring."],
  ["🧢", "Pure practice", "Unranked: leaderboards stay daily-only and fair for everyone."],
];

function Unlimited() {
  const sp = useSearchParams();
  const router = useRouter();
  const account = useAccount();
  const info = useApi<UnlimitedInfo>("/api/unlimited");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const checkout = sp.get("checkout");
  const sessionId = sp.get("session_id");

  // Returning from Stripe: confirm the subscription straight away (the webhook may lag).
  useEffect(() => {
    if (checkout !== "success") return;
    let id = sessionId?.startsWith("cs_") ? sessionId : null;
    try {
      id ??= sessionStorage.getItem("rb_checkout_session");
      sessionStorage.removeItem("rb_checkout_session");
    } catch {}
    if (!id) return;
    api("/api/billing/sync", { method: "POST", json: { sessionId: id } })
      .catch(() => null)
      .finally(() => {
        info.reload();
        account.reload();
        router.replace("/unlimited?checkout=success");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkout, sessionId]);

  async function subscribe() {
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ url: string } | { client_secret: string }>("/api/billing/checkout", { method: "POST" });
      if ("client_secret" in res) {
        setClientSecret(res.client_secret); // Stripe: show the embedded payment form
        setBusy(false);
      } else {
        window.location.href = res.url; // already subscribed, or local test subscription
      }
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (info.loading && !info.data) return <div className="card card-solid mx-auto h-72 max-w-2xl animate-pulse" />;
  if (info.error) return <p className="text-danger">{info.error.message} <button className="underline" onClick={info.reload}>Retry</button></p>;
  const u = info.data!;

  if (u.subscribed) return <GameRunner key="unlimited" mode="unlimited" unlimited={u} />;

  const a = account.data;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {a?.subscription?.paymentFailed && !a.subscription.active && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          Your Unlimited renewal payment failed, so access is paused. <Link href="/profile" className="font-semibold underline">Update your payment method</Link> to resume.
        </p>
      )}
      {checkout === "cancelled" && <p className="rounded-xl border border-line-strong px-4 py-3 text-sm text-muted">Checkout cancelled. You haven't been charged.</p>}
      <section className="card relative overflow-hidden p-7 text-center sm:p-10">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pitch via-gold to-pitch" />
        <p className="chip !border-gold/40 !text-gold">RABONA Unlimited</p>
        <h1 className="display mt-4 text-5xl font-black uppercase leading-[0.9] sm:text-6xl">One a day<br />not enough?</h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted">
          Unlimited, unranked football trivia whenever you want. The daily matchday stays free for everyone.
        </p>
        <p className="mt-6"><span className="scoreboard text-6xl font-bold">{UNLIMITED_PRICE}</span><span className="text-muted"> / month</span></p>
        <p className="text-xs text-dim">
          Renews monthly until cancelled. Cancel any time. Billed in USD. See the <Link href="/terms" className="underline">Terms</Link>.
        </p>

        <div className="mt-7">
          {!a ? (
            <span className="btn-primary opacity-60">Loading…</span>
          ) : !a.signedIn ? (
            <>
              <Link href="/login?callbackUrl=/unlimited" className="btn-primary text-lg">Sign in to subscribe →</Link>
              <p className="mt-2 text-xs text-dim">Your subscription is tied to your Google account.</p>
            </>
          ) : clientSecret ? (
            <div className="mx-auto max-w-lg anim-rise">
              <StripeCheckoutForm clientSecret={clientSecret} />
              <button className="mt-3 text-sm text-muted underline hover:text-chalk" onClick={() => setClientSecret(null)}>Cancel</button>
              <p className="mt-2 text-xs text-dim">Payments are processed securely by Stripe. Cancel any time from your profile.</p>
            </div>
          ) : (
            <>
              <button className="btn-primary text-lg" onClick={subscribe} disabled={busy}>
                {busy ? "Opening checkout…" : `Subscribe for ${UNLIMITED_PRICE}/month →`}
              </button>
              {a.billing.test && (
                <p className="mx-auto mt-3 max-w-sm rounded-xl border border-dashed border-gold/40 px-3 py-2 text-xs text-gold">
                  Test mode: Stripe isn't configured, so this activates a no-charge test subscription on this local server.
                </p>
              )}
              {!a.billing.stripe && !a.billing.test && <p className="mt-2 text-xs text-danger">Payments aren't configured on this server yet.</p>}
            </>
          )}
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {PERKS.map(([icon, title, body]) => (
          <div key={title} className="card p-5">
            <p className="text-2xl">{icon}</p>
            <p className="display mt-2 text-xl font-extrabold uppercase">{title}</p>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </div>
        ))}
      </section>
      <p className="text-center text-xs text-dim">
        Why unranked? Daily tables compare everyone on the same seven questions. Unlimited is practice, so it never affects rankings, streaks or daily stats.
      </p>
    </div>
  );
}
