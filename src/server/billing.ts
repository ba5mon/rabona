import "server-only";
import Stripe from "stripe";
import { GameError } from "./service";
import { mutate, read, type Subscription } from "./store";

export const PRICE_CENTS = 500;
export const STRIPE_ENABLED = !!process.env.STRIPE_SECRET_KEY;
/** Without Stripe keys, local development grants a clearly-labelled, no-charge test subscription. */
export const TEST_BILLING = !STRIPE_ENABLED && process.env.NODE_ENV !== "production";

let client: Stripe | null = null;
function stripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new GameError(503, "Payments aren't configured yet.");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

export function isActive(s: Subscription | undefined): boolean {
  return !!s && (s.status === "active" || s.status === "trialing") && s.currentPeriodEnd > Date.now();
}

export async function requireSubscriber(playerId: string) {
  const sub = await read((db) => db.players[playerId]?.subscription);
  if (!isActive(sub)) throw new GameError(402, "Unlimited mode needs an active RABONA Unlimited subscription.");
}

function toSubscription(sub: Stripe.Subscription): Subscription {
  // Newer API versions moved current_period_end onto the subscription items.
  const raw = sub as unknown as { current_period_end?: number };
  const end = raw.current_period_end ?? sub.items.data[0]?.current_period_end ?? 0;
  return {
    status: sub.status,
    currentPeriodEnd: end * 1000,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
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

export async function createCheckout(playerId: string, origin: string): Promise<{ url: string } | { client_secret: string }> {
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

  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [
      process.env.STRIPE_PRICE_ID
        ? { price: process.env.STRIPE_PRICE_ID, quantity: 1 }
        : {
            quantity: 1,
            price_data: {
              currency: "usd", unit_amount: PRICE_CENTS, recurring: { interval: "month" },
              product_data: { name: "RABONA Unlimited", description: "Unlimited unranked football trivia" },
            },
          },
    ],
    // Configured in Stripe Checkout Studio (embedded form).
    ui_mode: "form",
    billing_address_collection: "auto",
    phone_number_collection: { enabled: false },
    automatic_tax: { enabled: false },
    payment_method_collection: "always",
    submit_type: "auto",
    integration_identifier: "custom_embedded_web_0001",
    return_url: `${origin}/unlimited?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    // Ties the payment to the player so the webhook and success page can grant access.
    customer: player.subscription?.customerId ?? undefined,
    customer_email: player.subscription?.customerId ? undefined : player.account.email ?? undefined,
    client_reference_id: playerId,
    metadata: { playerId },
    subscription_data: { metadata: { playerId } },
  });
  if (!session.client_secret) throw new GameError(502, "Stripe didn't return a checkout session.");
  return { client_secret: session.client_secret };
}

/** Called on the success redirect so access is instant even before the webhook lands. */
export async function syncCheckout(playerId: string, sessionId: string) {
  if (!STRIPE_ENABLED) return;
  const s = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
  if (s.client_reference_id !== playerId) throw new GameError(403, "That checkout belongs to another player.");
  if (s.subscription && typeof s.subscription !== "string") await save(playerId, toSubscription(s.subscription));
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
  const portal = await stripe().billingPortal.sessions.create({ customer: sub.customerId, return_url: `${origin}/profile` });
  return { url: portal.url };
}

export async function handleWebhook(body: string, signature: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signature) throw new GameError(400, "Webhook not configured.");
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    throw new GameError(400, "Invalid webhook signature.");
  }
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      const playerId = s.client_reference_id ?? s.metadata?.playerId;
      if (playerId && typeof s.subscription === "string") {
        await save(playerId, toSubscription(await stripe().subscriptions.retrieve(s.subscription)));
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const playerId = sub.metadata?.playerId;
      if (playerId) await save(playerId, toSubscription(sub));
      break;
    }
    // Recommended billing events: each monthly renewal, and renewals that fail.
    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const ref = invoice.parent?.subscription_details?.subscription;
      const subscriptionId = typeof ref === "string" ? ref : ref?.id;
      if (!subscriptionId) break; // not a subscription invoice
      const sub = await stripe().subscriptions.retrieve(subscriptionId);
      const playerId = sub.metadata?.playerId;
      if (!playerId) break; // not a RABONA Unlimited subscription
      await save(playerId, {
        ...toSubscription(sub),
        paymentFailedAt: event.type === "invoice.payment_failed" ? Date.now() : null,
      });
      break;
    }
  }
  return { received: true };
}
