import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { GameError } from "./service";
import { mutate, read, type Subscription } from "./store";

/**
 * Payments through Paddle Billing (merchant of record). Checkout runs in Paddle.js on the client; the
 * server tells it which price to sell, confirms the result, and keeps subscriptions in sync from webhooks.
 * The player is identified by `custom_data.playerId`, which Paddle copies from the checkout onto the
 * transaction and the subscription.
 */
const API_KEY = process.env.PADDLE_API_KEY ?? "";
const PRICE_ID = process.env.PADDLE_PRICE_ID ?? "";
export const PADDLE_ENABLED = !!(API_KEY && PRICE_ID);
/** Sandbox keys contain "_sdbx_"; PADDLE_ENVIRONMENT overrides. */
const SANDBOX = (process.env.PADDLE_ENVIRONMENT ?? (API_KEY.includes("_sdbx_") ? "sandbox" : "production")) === "sandbox";
const API = SANDBOX ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
/** Without Paddle keys, local development grants a clearly-labelled, no-charge test subscription. */
export const TEST_BILLING = !PADDLE_ENABLED && process.env.NODE_ENV !== "production";
/** Webhooks older than this are rejected (replay protection). Generous enough for a sleeping free host. */
const WEBHOOK_TOLERANCE_S = 300;

async function paddle<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!API_KEY) throw new GameError(503, "Payments aren't configured yet.");
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { detail?: string; code?: string } } | null;
  if (!res.ok || !json?.data) {
    console.error(`[rabona] Paddle ${path} failed:`, res.status, json?.error?.code, json?.error?.detail);
    throw new GameError(502, "The payment provider didn't respond as expected. Please try again.");
  }
  return json.data;
}

interface PaddleSubscription {
  id: string;
  status: string; // active, trialing, past_due, paused, canceled
  customer_id: string;
  custom_data: { playerId?: string } | null;
  current_billing_period: { starts_at: string; ends_at: string } | null;
  scheduled_change: { action: string; effective_at: string } | null;
  canceled_at: string | null;
}
interface PaddleTransaction {
  id: string;
  status: string;
  subscription_id: string | null;
  customer_id: string | null;
  custom_data: { playerId?: string } | null;
}

export function isActive(s: Subscription | undefined): boolean {
  return !!s && (s.status === "active" || s.status === "trialing") && s.currentPeriodEnd > Date.now();
}

export async function requireSubscriber(playerId: string) {
  const sub = await read((db) => db.players[playerId]?.subscription);
  if (!isActive(sub)) throw new GameError(402, "Unlimited mode needs an active RABONA Unlimited subscription.");
}

function toSubscription(sub: PaddleSubscription): Subscription {
  const end = sub.current_billing_period?.ends_at ?? sub.canceled_at ?? null;
  return {
    status: sub.status,
    currentPeriodEnd: end ? Date.parse(end) : 0,
    cancelAtPeriodEnd: sub.scheduled_change?.action === "cancel",
    customerId: sub.customer_id,
    subscriptionId: sub.id,
    test: false,
  };
}

async function save(playerId: string, s: Subscription) {
  await mutate((db) => {
    const p = db.players[playerId];
    if (!p) return;
    // Keep the failed-payment flag unless this update sets or clears it.
    p.subscription = { ...s, paymentFailedAt: s.paymentFailedAt !== undefined ? s.paymentFailedAt : p.subscription?.paymentFailedAt ?? null };
  });
}

export type CheckoutStart =
  | { url: string }
  | { paddle: { priceId: string; email: string | null; customData: { playerId: string } } };

export async function createCheckout(playerId: string, origin: string): Promise<CheckoutStart> {
  const player = await read((db) => db.players[playerId]);
  if (!player?.account) throw new GameError(401, "Sign in first so your subscription is tied to your account.");
  if (isActive(player.subscription)) return { url: `${origin}/unlimited` };

  if (TEST_BILLING) {
    await save(playerId, {
      status: "active", currentPeriodEnd: Date.now() + 30 * 86_400_000, cancelAtPeriodEnd: false,
      customerId: null, subscriptionId: null, test: true,
    });
    return { url: `${origin}/unlimited?checkout=success` };
  }
  if (!PADDLE_ENABLED) throw new GameError(503, "Payments aren't configured yet.");
  // Paddle.js opens the checkout in the browser with these values.
  return { paddle: { priceId: PRICE_ID, email: player.account.email, customData: { playerId } } };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Called when Paddle.js reports a completed checkout, so access is instant even before the webhook lands. */
export async function syncCheckout(playerId: string, transactionId: string) {
  if (!PADDLE_ENABLED) return;
  // The subscription is attached to the transaction moments after payment; wait briefly for it.
  for (let i = 0; i < 6; i++) {
    const txn = await paddle<PaddleTransaction>(`/transactions/${encodeURIComponent(transactionId)}`);
    if (txn.custom_data?.playerId !== playerId) throw new GameError(403, "That checkout belongs to another player.");
    if (txn.subscription_id) {
      await save(playerId, toSubscription(await paddle<PaddleSubscription>(`/subscriptions/${txn.subscription_id}`)));
      return;
    }
    await sleep(1000);
  }
  // Not attached yet: the subscription.created webhook will grant access shortly.
}

export async function createPortal(playerId: string, origin: string): Promise<{ url: string }> {
  const sub = await read((db) => db.players[playerId]?.subscription);
  if (!sub) throw new GameError(404, "No subscription found.");
  if (sub.test) {
    // Test subscriptions: "manage" simply cancels, so the paywall can be exercised again.
    await save(playerId, { ...sub, status: "canceled", currentPeriodEnd: Date.now() });
    return { url: `${origin}/unlimited?checkout=cancelled` };
  }
  if (!sub.customerId) throw new GameError(404, "No billing account found.");
  // Paddle's hosted customer portal: update the card, see invoices, cancel. Links are short-lived.
  const portal = await paddle<{ urls: { general: { overview: string } } }>(`/customers/${sub.customerId}/portal-sessions`, {
    method: "POST",
    body: sub.subscriptionId ? { subscription_ids: [sub.subscriptionId] } : {},
  });
  return { url: portal.urls.general.overview };
}

/** Paddle-Signature: "ts=<unix>;h1=<hex hmac>" over `${ts}:${rawBody}` with the destination's secret. */
export function verifySignature(body: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!header) return false;
  const parts = header.split(";").map((p) => p.split("=") as [string, string]);
  const ts = parts.find(([k]) => k === "ts")?.[1];
  const sigs = parts.filter(([k]) => k === "h1").map(([, v]) => v);
  if (!ts || !sigs.length || !/^\d+$/.test(ts)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > WEBHOOK_TOLERANCE_S) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex"));
  // Several h1 values appear while a secret is being rotated; any match is valid.
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export async function handleWebhook(body: string, signature: string | null) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) throw new GameError(400, "Webhook not configured.");
  if (!verifySignature(body, signature, secret)) throw new GameError(400, "Invalid webhook signature.");
  const event = JSON.parse(body) as { event_type: string; data: PaddleSubscription & PaddleTransaction };

  switch (event.event_type) {
    case "subscription.created":
    case "subscription.activated":
    case "subscription.updated":
    case "subscription.trialing":
    case "subscription.past_due":
    case "subscription.paused":
    case "subscription.resumed":
    case "subscription.canceled": {
      const sub = event.data as PaddleSubscription;
      const playerId = sub.custom_data?.playerId;
      if (playerId) await save(playerId, toSubscription(sub));
      break;
    }
    // Monthly renewals that succeed (clear the warning) or fail (show "update your card").
    case "transaction.completed":
    case "transaction.payment_failed": {
      const txn = event.data as PaddleTransaction;
      if (!txn.subscription_id) break; // not a subscription payment
      const sub = await paddle<PaddleSubscription>(`/subscriptions/${txn.subscription_id}`);
      const playerId = sub.custom_data?.playerId ?? txn.custom_data?.playerId;
      if (!playerId) break; // not a RABONA Unlimited subscription
      await save(playerId, {
        ...toSubscription(sub),
        paymentFailedAt: event.event_type === "transaction.payment_failed" ? Date.now() : null,
      });
      break;
    }
  }
  return { received: true };
}
