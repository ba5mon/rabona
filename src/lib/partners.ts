/**
 * Partners (creators we have a deal with). Each gets a link, playrabona.app/?ref=<id> (on any page): the visitor is
 * remembered as theirs (the rb_ref cookie, then on their player), Paddle's checkout opens with the partner's
 * discount code already applied, and every payment is recorded against the partner (src/server/partners.ts,
 * /admin/partners). The discount code must exist in Paddle (Catalog → Discounts) with exactly this code.
 * To add a partner: a new line here, then create its discount in Paddle.
 */
export interface Partner { name: string; discountCode: string | null }
export const PARTNERS: Record<string, Partner> = {
  cfcdr: { name: "cfcdr", discountCode: "cfcdr" },
};
export const REF_COOKIE = "rb_ref";
/** How long a partner link is remembered on a visitor who hasn't bought yet. */
export const REF_DAYS = 90;
/** The partner id if `s` is one of ours ("CFCDR" works too), else null. */
export function partnerId(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const id = s.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PARTNERS, id) ? id : null;
}
