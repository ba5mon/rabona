import "server-only";
import {
  Environment,
  EventName,
  Paddle,
  type CustomerNotification,
  type EventEntity,
  type Subscription as PaddleSubscription,
  type SubscriptionNotification,
  type TransactionNotification,
  type AdjustmentNotification,
} from "@paddle/paddle-node-sdk";
import { FOUNDER, type CheckoutPlan } from "@/lib/shared";
import { GameError } from "./service";
import { hasUnlimited, isActive } from "./access";
import { mutate, read, type PaddleSubscriptionRec, type Subscription } from "./store";
import { checkoutPartner, recordPartnerSale, refundPartnerSale } from "./partners";
import { partnerId } from "@/lib/partners";

export { isActive };

/**
 * Payments through Paddle Billing (merchant of record). Checkout runs in Paddle.js on the client; the
 * server tells it which price to sell, and mirrors Paddle's customers and subscriptions from signed
 * webhooks. The player is identified by `custom_data.playerId`, which Paddle copies from the checkout
 * onto the transaction and the subscription.
 */
const API_KEY = process.env.PADDLE_API_KEY ?? "";
const PRICE_ID = process.env.PADDLE_PRICE_ID ?? ""; // $5 / month
const PRICE_ID_YEARLY = process.env.PADDLE_PRICE_ID_YEARLY ?? ""; // $45 / year
const PRICE_ID_LIFETIME = process.env.PADDLE_PRICE_ID_LIFETIME ?? ""; // $10 once: Founder's Pass (a one-time price; $30 until 2 Dec 2026)
/** Yearly is offered only once its price is configured. */
export const YEARLY_ENABLED = !!PRICE_ID_YEARLY;
export const PADDLE_ENABLED = !!(API_KEY && PRICE_ID);
/** The Founder's Pass is offered once its one-time price is configured (or in local test billing). */
export const FOUNDER_ENABLED = !!PRICE_ID_LIFETIME || (!(API_KEY && PRICE_ID) && process.env.NODE_ENV !== "production");
/** Sandbox keys contain "_sdbx_"; PADDLE_ENVIRONMENT overrides. */
const ENVIRONMENT =
  (process.env.PADDLE_ENVIRONMENT ?? (API_KEY.includes("_sdbx_") ? "sandbox" : "production")) === "sandbox"
    ? Environment.sandbox
    : Environment.production;
/** Without Paddle keys, local development grants a clearly-labelled, no-charge test subscription. */
export const TEST_BILLING = !PADDLE_ENABLED && process.env.NODE_ENV !== "production";
/** How many processed event ids to remember for de-duplication. */
const EVENT_MEMORY = 500;

type G = { __rabonaPaddle?: Paddle };
const g = globalThis as G;
/** The SDK client. Webhook verification only needs the signing secret, so it works without an API key too. */
function paddle(): Paddle {
  g.__rabonaPaddle ??= new Paddle(API_KEY || "unset", { environment: ENVIRONMENT });
  return g.__rabonaPaddle;
}
function requireApi() {
  if (!API_KEY) throw new GameError(503, "Payments aren't configured yet.");
  return paddle();
}

// ---------- access ----------

export async function requireSubscriber(playerId: string) {
  const player = await read((db) => db.players[playerId]);
  if (!hasUnlimited(player)) throw new GameError(402, "Unlimited mode needs an active RABONA Unlimited subscription or voucher.");
}

// ---------- mirroring ----------

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : null);

type SubLike = SubscriptionNotification | PaddleSubscription;
function mirrorOf(sub: SubLike, prev: PaddleSubscriptionRec | undefined): PaddleSubscriptionRec {
  const item = sub.items[0];
  const playerId = (sub.customData as { playerId?: unknown } | null)?.playerId;
  const ref = partnerId((sub.customData as { ref?: unknown } | null)?.ref);
  return {
    subscriptionId: sub.id,
    customerId: sub.customerId,
    playerId: typeof playerId === "string" ? playerId : prev?.playerId ?? null,
    ref: ref ?? prev?.ref ?? null,
    status: sub.status,
    priceId: item?.price?.id ?? prev?.priceId ?? "",
    productId: item?.price?.productId ?? prev?.productId ?? "",
    currentPeriodEnd: ms(sub.currentBillingPeriod?.endsAt),
    scheduledChangeAction: sub.scheduledChange?.action ?? null,
    scheduledChangeAt: ms(sub.scheduledChange?.effectiveAt),
    canceledAt: ms(sub.canceledAt),
    paymentFailedAt: prev?.paymentFailedAt ?? null,
    createdAt: ms(sub.createdAt) ?? Date.now(),
    updatedAt: ms(sub.updatedAt) ?? Date.now(),
  };
}

/** The player-facing view the rest of the app reads (account chip, paywall, profile). */
function toPlayerSubscription(m: PaddleSubscriptionRec): Subscription {
  return {
    status: m.status,
    currentPeriodEnd: m.currentPeriodEnd ?? m.canceledAt ?? 0,
    cancelAtPeriodEnd: m.scheduledChangeAction === "cancel",
    customerId: m.customerId,
    subscriptionId: m.subscriptionId,
    test: false,
    paymentFailedAt: m.paymentFailedAt,
    plan: PRICE_ID_YEARLY && m.priceId === PRICE_ID_YEARLY ? "yearly" : "monthly",
  };
}

/**
 * Upsert a subscription by its Paddle id. Idempotent, and safe against out-of-order delivery: a version
 * older than the one stored (by Paddle's updated_at) is ignored. Returns false when it was stale.
 */
export async function upsertSubscription(sub: SubLike): Promise<boolean> {
  return mutate((db) => {
    const prev = db.paddleSubscriptions[sub.id];
    const next = mirrorOf(sub, prev);
    if (prev && next.updatedAt < prev.updatedAt) return false;
    db.paddleSubscriptions[sub.id] = next;
    const customer = db.paddleCustomers[next.customerId];
    if (customer && next.playerId && !customer.playerId) customer.playerId = next.playerId;
    const player = next.playerId ? db.players[next.playerId] : undefined;
    if (player) player.subscription = toPlayerSubscription(next);
    return true;
  });
}

async function upsertCustomer(c: CustomerNotification): Promise<boolean> {
  return mutate((db) => {
    const prev = db.paddleCustomers[c.id];
    const updatedAt = ms(c.updatedAt) ?? Date.now();
    if (prev && updatedAt < prev.updatedAt) return false;
    // Link to a player already known through one of this customer's subscriptions.
    const linked = Object.values(db.paddleSubscriptions).find((s) => s.customerId === c.id && s.playerId)?.playerId ?? null;
    db.paddleCustomers[c.id] = {
      customerId: c.id,
      email: c.email,
      playerId: prev?.playerId ?? linked,
      createdAt: prev?.createdAt ?? ms(c.createdAt) ?? Date.now(),
      updatedAt,
    };
    return true;
  });
}

/** Renewal paid (clear the warning) or failed (show "update your card"). Only touches an existing mirror. */
async function markPayment(subscriptionId: string, failed: boolean) {
  await mutate((db) => {
    const m = db.paddleSubscriptions[subscriptionId];
    if (!m) return; // subscription.created hasn't landed yet; it carries the state
    m.paymentFailedAt = failed ? Date.now() : null;
    const player = m.playerId ? db.players[m.playerId] : undefined;
    if (player) player.subscription = toPlayerSubscription(m);
  });
}

// ---------- checkout ----------

export type CheckoutStart =
  | { url: string }
  | { paddle: { priceId: string; email: string | null; customData: { playerId: string; ref?: string }; discountCode?: string } };

/** What Paddle's checkout opens with: the buyer, and a partner's link (custom data + its discount code) if they came through one. */
async function paddleCheckout(playerId: string, priceId: string, email: string | null): Promise<Extract<CheckoutStart, { paddle: unknown }>> {
  const partner = await checkoutPartner(playerId);
  return { paddle: {
    priceId, email, customData: partner ? { playerId, ref: partner.ref } : { playerId },
    ...(partner?.discountCode ? { discountCode: partner.discountCode } : {}),
  } };
}

/** Founder's Passes still for sale. */
export async function foundersLeft(): Promise<number> {
  return read((db) => Math.max(0, FOUNDER.limit - Object.keys(db.lifetimePasses).length));
}

/**
 * Record a Founder's Pass sale once (idempotent by transaction id) and give the buyer lifetime Unlimited.
 * Sales are counted when paid, so if two people pay for the very last pass at the same moment, both keep it.
 */
async function grantLifetime(playerId: string, transactionId: string, test: boolean) {
  await mutate((db) => {
    if (db.lifetimePasses[transactionId]) return;
    const p = db.players[playerId];
    if (!p) return;
    db.lifetimePasses[transactionId] = { playerId, at: Date.now() };
    p.lifetime ??= { transactionId: test ? null : transactionId, purchasedAt: Date.now(), test };
  });
}

/** A refunded Founder's Pass: lifetime Unlimited ends and the pass goes back on sale. */
async function revokeLifetime(transactionId: string) {
  await mutate((db) => {
    const sale = db.lifetimePasses[transactionId];
    if (!sale) return;
    delete db.lifetimePasses[transactionId];
    const p = db.players[sale.playerId];
    if (p?.lifetime?.transactionId === transactionId) delete p.lifetime;
  });
}

/**
 * A fully refunded subscription payment (Refund Policy: "Unlimited access for that billing period ends and the
 * subscription is cancelled, so you won't be charged again"). Unlimited ends on the site at once, and the subscription
 * is cancelled in Paddle immediately so there's no next charge. Paddle then sends subscription.canceled, which the
 * mirror applies as usual. A partial refund (a goodwill gesture) changes nothing. Nothing is deleted.
 */
async function endRefundedSubscription(adj: AdjustmentNotification) {
  const subscriptionId = adj.subscriptionId;
  if (!subscriptionId || adj.type !== "full") return;
  const at = ms(adj.updatedAt) ?? Date.now();
  const wasLive = await mutate((db) => {
    const m = db.paddleSubscriptions[subscriptionId];
    if (!m) return true; // not mirrored yet: still cancel it in Paddle; its canceled event will carry the state
    const live = m.status !== "canceled";
    m.status = "canceled";
    m.canceledAt ??= at;
    m.scheduledChangeAction = null;
    m.scheduledChangeAt = null;
    m.updatedAt = Math.max(m.updatedAt, at); // an older "active" delivery arriving late can't switch it back on
    const player = m.playerId ? db.players[m.playerId] : undefined;
    if (player) player.subscription = toPlayerSubscription(m);
    return live;
  });
  if (!wasLive || !API_KEY) return;
  try {
    await paddle().subscriptions.cancel(subscriptionId, { effectiveFrom: "immediately" });
  } catch (e) {
    // Already canceled in Paddle, or Paddle unreachable: access has ended here either way. Logged so a subscription
    // that didn't cancel can be cancelled by hand in the Paddle dashboard.
    console.error(`[rabona] refund: couldn't cancel subscription ${subscriptionId} in Paddle:`, (e as Error).message);
  }
}

const isLifetimeTxn = (txn: { items?: { price?: { id?: string } | null; priceId?: string }[] }) =>
  !!PRICE_ID_LIFETIME && (txn.items ?? []).some((i) => (i.price?.id ?? i.priceId) === PRICE_ID_LIFETIME);
/** Which plan a payment was for, from its price (for a partner's share). */
function planOfTxn(txn: { items?: { price?: { id?: string } | null; priceId?: string }[] }): "monthly" | "yearly" | "lifetime" | null {
  const ids = (txn.items ?? []).map((i) => i.price?.id ?? i.priceId);
  if (PRICE_ID_LIFETIME && ids.includes(PRICE_ID_LIFETIME)) return "lifetime";
  if (PRICE_ID_YEARLY && ids.includes(PRICE_ID_YEARLY)) return "yearly";
  if (PRICE_ID && ids.includes(PRICE_ID)) return "monthly";
  return null;
}

export async function createCheckout(playerId: string, origin: string, plan: CheckoutPlan): Promise<CheckoutStart> {
  const player = await read((db) => db.players[playerId]);
  if (!player?.account) throw new GameError(401, "Sign in first so your subscription is tied to your account.");
  if (plan === "lifetime") {
    if (player.lifetime) return { url: `${origin}/unlimited` };
    if (!FOUNDER_ENABLED) throw new GameError(503, "The Founder's Pass isn't available.");
    if ((await foundersLeft()) <= 0) throw new GameError(410, "All 50 Founder's Passes have been claimed. Monthly and yearly plans are still available.");
    if (TEST_BILLING) {
      await grantLifetime(playerId, `test:${playerId}`, true);
      return { url: `${origin}/unlimited?checkout=success` };
    }
    if (!PADDLE_ENABLED) throw new GameError(503, "Payments aren't configured yet.");
    return paddleCheckout(playerId, PRICE_ID_LIFETIME, player.account.email);
  }
  if (player.lifetime) return { url: `${origin}/unlimited` }; // lifetime already: no subscription needed
  // One subscription per player: an active one (monthly or yearly) never opens a second checkout.
  if (isActive(player.subscription)) return { url: `${origin}/unlimited` };

  if (TEST_BILLING) {
    await mutate((db) => {
      const p = db.players[playerId];
      if (p) p.subscription = {
        status: "active", currentPeriodEnd: Date.now() + (plan === "yearly" ? 365 : 30) * 86_400_000, cancelAtPeriodEnd: false,
        customerId: null, subscriptionId: null, test: true, paymentFailedAt: null, plan,
      };
    });
    return { url: `${origin}/unlimited?checkout=success` };
  }
  if (!PADDLE_ENABLED) throw new GameError(503, "Payments aren't configured yet.");
  if (plan === "yearly" && !YEARLY_ENABLED) throw new GameError(503, "The yearly plan isn't available yet.");
  // Paddle.js opens the checkout in the browser with these values. Quantity is always 1; set each price's
  // quantity limits to 1–1 in Paddle so the checkout doesn't offer a quantity selector.
  return paddleCheckout(playerId, plan === "yearly" ? PRICE_ID_YEARLY : PRICE_ID, player.account.email);
}

const sleep = (n: number) => new Promise((r) => setTimeout(r, n));

/** Called when Paddle.js reports a completed checkout, so access is instant even before the webhook lands. */
export async function syncCheckout(playerId: string, transactionId: string) {
  if (!PADDLE_ENABLED) return;
  const api = requireApi();
  // The subscription is attached to the transaction moments after payment; wait briefly for it.
  for (let i = 0; i < 6; i++) {
    const txn = await api.transactions.get(transactionId).catch(() => null);
    if (!txn) throw new GameError(404, "Checkout not found.");
    if ((txn.customData as { playerId?: unknown } | null)?.playerId !== playerId) throw new GameError(403, "That checkout belongs to another player.");
    if (isLifetimeTxn(txn as never)) {
      // One-time Founder's Pass: no subscription follows; grant once the payment is through.
      if (txn.status === "completed" || txn.status === "paid") {
        await grantLifetime(playerId, txn.id, false);
        return;
      }
      await sleep(1000);
      continue;
    }
    if (txn.subscriptionId) {
      await upsertSubscription(await api.subscriptions.get(txn.subscriptionId));
      return;
    }
    await sleep(1000);
  }
  // Not attached yet: the subscription.created webhook will grant access shortly.
}

// ---------- customer portal ----------

/**
 * Mint a Paddle customer portal session for the signed-in player (update card, invoices, cancel). The
 * customer id is resolved server-side from the player's own subscription, never taken from the client.
 */
export async function createPortal(playerId: string, origin: string): Promise<{ url: string }> {
  const { sub, mirror } = await read((db) => {
    const sub = db.players[playerId]?.subscription;
    const mirror = Object.values(db.paddleSubscriptions)
      .filter((s) => s.playerId === playerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    return { sub, mirror };
  });
  if (sub?.test) {
    // Test subscriptions: "manage" simply cancels, so the paywall can be exercised again.
    await mutate((db) => {
      const p = db.players[playerId];
      if (p?.subscription) p.subscription = { ...p.subscription, status: "canceled", currentPeriodEnd: Date.now() };
    });
    return { url: `${origin}/unlimited?checkout=cancelled` };
  }
  const customerId = mirror?.customerId ?? sub?.customerId;
  const subscriptionId = mirror?.subscriptionId ?? sub?.subscriptionId;
  if (!customerId) throw new GameError(404, "There's no Paddle billing account on this profile yet. If you subscribed, contact us and we'll link it.");
  const api = requireApi();
  try {
    const session = await api.customerPortalSessions.create(customerId, subscriptionId ? [subscriptionId] : []);
    return { url: session.urls.general.overview };
  } catch (e) {
    const err = e as { code?: string; detail?: string; message?: string };
    console.error("[rabona] Paddle portal session failed:", err.code, err.detail ?? err.message);
    // Fallback: the subscription's own Paddle-hosted links (update card, or cancel), which need only read access.
    if (subscriptionId) {
      try {
        const live = await api.subscriptions.get(subscriptionId);
        const url = live.managementUrls?.updatePaymentMethod ?? live.managementUrls?.cancel;
        if (url) return { url };
      } catch (e2) {
        const err2 = e2 as { code?: string; detail?: string; message?: string };
        console.error("[rabona] Paddle subscription lookup failed:", err2.code, err2.detail ?? err2.message);
      }
    }
    throw new GameError(502, `Couldn't open the billing page${err.code ? ` (Paddle: ${err.code})` : ""}. Please try again, or contact us.`);
  }
}

// ---------- webhooks ----------

/**
 * Verify, de-duplicate and route one Paddle delivery. `rawBody` must be the exact request text (verification
 * signs the raw bytes). A failed verification throws a 400 so Paddle doesn't treat it as delivered.
 */
export async function handleWebhook(rawBody: string, signature: string | null) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) throw new GameError(400, "Webhook not configured.");
  if (!signature) throw new GameError(400, "Missing Paddle-Signature header.");
  let event: EventEntity;
  try {
    event = await paddle().webhooks.unmarshal(rawBody, secret, signature);
  } catch {
    throw new GameError(400, "Invalid webhook signature.");
  }

  const seen = await read((db) => db.paddleEvents.includes(event.eventId));
  if (seen) return { received: true, duplicate: true };

  switch (event.eventType) {
    case EventName.SubscriptionCreated:
    case EventName.SubscriptionUpdated:
    case EventName.SubscriptionCanceled:
    case EventName.SubscriptionActivated:
    case EventName.SubscriptionTrialing:
    case EventName.SubscriptionPastDue:
    case EventName.SubscriptionPaused:
    case EventName.SubscriptionResumed:
      await upsertSubscription(event.data as SubscriptionNotification);
      break;
    case EventName.CustomerCreated:
    case EventName.CustomerUpdated:
      await upsertCustomer(event.data as CustomerNotification);
      break;
    case EventName.TransactionCompleted:
    case EventName.TransactionPaymentFailed: {
      const txn = event.data as TransactionNotification;
      if (txn.subscriptionId) await markPayment(txn.subscriptionId, event.eventType === EventName.TransactionPaymentFailed);
      // A paid Founder's Pass (one-time price, no subscription).
      const buyer = (txn.customData as { playerId?: unknown } | null)?.playerId;
      if (event.eventType === EventName.TransactionCompleted && !txn.subscriptionId && typeof buyer === "string" && isLifetimeTxn(txn as never)) {
        await grantLifetime(buyer, txn.id, false);
      }
      // A payment by someone a partner brought in (first payments and renewals): credited to the partner.
      if (event.eventType === EventName.TransactionCompleted) await recordPartnerSale(txn, planOfTxn(txn as never));
      break;
    }
    case EventName.AdjustmentCreated:
    case EventName.AdjustmentUpdated: {
      // An approved refund (Refund Policy): a Founder's Pass loses its lifetime Unlimited and the spot is freed; a fully
      // refunded subscription payment ends Unlimited and cancels the subscription. Refunds start "pending_approval"
      // and arrive again as adjustment.updated once Paddle approves them.
      const adj = event.data as AdjustmentNotification;
      if (adj.action === "refund" && adj.status === "approved") {
        if (adj.type === "full") await refundPartnerSale(adj.transactionId);
        await revokeLifetime(adj.transactionId);
        await endRefundedSubscription(adj);
      }
      break;
    }
    default:
      break; // other event types are acknowledged and ignored
  }

  await mutate((db) => {
    db.paddleEvents.push(event.eventId);
    if (db.paddleEvents.length > EVENT_MEMORY) db.paddleEvents.splice(0, db.paddleEvents.length - EVENT_MEMORY);
  });
  return { received: true };
}
