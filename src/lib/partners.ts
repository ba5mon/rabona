/**
 * Partners (creators we have a deal with). Each gets a link, playrabona.app/?ref=<id> (on any page): the visitor is
 * remembered as theirs (the rb_ref cookie, then on their player), Paddle's checkout opens with the partner's
 * discount code already applied, and every payment is recorded against the partner (src/server/partners.ts,
 * /admin/partners). The discount code must exist in Paddle (Catalog → Discounts) with exactly this code.
 * To add a partner: a new line here, then create its discount in Paddle.
 */
export interface Partner {
  name: string; discountCode: string | null;
  /** The partner's cut of each payment (0.25 = 25%), worked out on PAYOUT_BASE below. Null: no revenue share. */
  share: number | null;
}
export const PARTNERS: Record<string, Partner> = {
  cfcdr: { name: "cfcdr", discountCode: "cfcdr", share: 0.25 },
  haifoot: { name: "Haitam (@hai_foot_tam)", discountCode: "HAIFOOT", share: 0.25 },
};
/**
 * What a partner's share is worked out on, per payment, in US cents: the full price minus the 10% partner discount
 * and Paddle's 5% (both of the full price), so 85% of it. Monthly $5 → $4.25, yearly $45 → $38.25, Founder's Pass
 * $10 → $8.50. The same for renewals.
 */
export const PAYOUT_BASE = { monthly: 425, yearly: 3825, lifetime: 850 } as const;
/** The Founder's Pass cost $30 until FOUNDER_PRICE_CUT_AT: passes sold before it keep the old base ($25.50). */
export const FOUNDER_PRICE_CUT_AT = Date.parse("2026-12-02T14:06:00Z");
export const PAYOUT_BASE_LIFETIME_BEFORE_CUT = 2550;
export type PayoutPlan = keyof typeof PAYOUT_BASE;
export const REF_COOKIE = "rb_ref";
/**
 * Each partner's private stats page is playrabona.app/partner/<id>?key=<secret>. The secret is set on Render as
 * PARTNER_KEY_<ID> (e.g. PARTNER_KEY_CFCDR), never in the code; without it the page doesn't open.
 */
export const partnerKeyEnv = (id: string) => `PARTNER_KEY_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
/** How long a partner link is remembered on a visitor who hasn't bought yet. */
export const REF_DAYS = 90;
/** The partner id if `s` is one of ours ("CFCDR" works too), else null. */
export function partnerId(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const id = s.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PARTNERS, id) ? id : null;
}
