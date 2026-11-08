import type { AccountInfo } from "./shared";

/** The owner's Ko-fi page for one-off tips (paid out by Ko-fi, not Paddle). */
export const KOFI_URL = "https://ko-fi.com/playrabona";

/** Has Unlimited right now (subscription, Founder's Pass or voucher): these players don't see ads or the Support links. */
export const hasUnlimited = (a: AccountInfo | null | undefined) => !!a && !!(a.subscription?.active || a.lifetime || a.voucherUntil);

/** Show the Support link only once the account has loaded and the player has no Unlimited. */
export const showSupport = (a: AccountInfo | null | undefined) => !!a && !hasUnlimited(a);
