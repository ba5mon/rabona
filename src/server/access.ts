import type { Subscription } from "./store";

/**
 * Does this subscription grant RABONA Unlimited (and the VIP badge) right now? `active` and `trialing` do,
 * even with a scheduled cancel or pause pending (the player keeps what they paid for until it takes effect).
 * `past_due` (renewal failed), `paused` and `canceled` don't. Local test subscriptions also expire by date.
 * Kept free of billing imports so the game service can use it without a circular dependency.
 */
export function isActive(s: Subscription | undefined): boolean {
  if (!s) return false;
  const granted = s.status === "active" || s.status === "trialing";
  return s.test ? granted && s.currentPeriodEnd > Date.now() : granted;
}
