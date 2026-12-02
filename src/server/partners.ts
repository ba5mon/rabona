import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { FOUNDER_PRICE_CUT_AT, PARTNERS, PAYOUT_BASE, PAYOUT_BASE_LIFETIME_BEFORE_CUT, REF_COOKIE, partnerId, partnerKeyEnv, type PayoutPlan } from "@/lib/partners";
import { mutate, read, type PartnerSaleRec } from "./store";
import { isActive } from "./access";
import { GameError } from "./service";
import { dateKey } from "./daily";

/**
 * Partner links (src/lib/partners.ts): who a partner brought in, and what they paid. A player is tagged once, with
 * the first partner link they came through; their Paddle checkouts carry the partner (custom_data.ref) and open with
 * the partner's discount code; each completed payment, renewals included, is recorded once in db.partnerSales.
 * A partner's share of a payment = their share (e.g. 25%) of the plan's PAYOUT_BASE (85% of the full price).
 */

/** The partner from the visitor's rb_ref cookie (set by a ?ref= link), if any. */
export async function refFromCookie(): Promise<string | null> {
  return partnerId((await cookies()).get(REF_COOKIE)?.value);
}

/** Tag a player with the partner whose link they came through (the first one only). */
export async function tagPlayer(playerId: string | null | undefined, ref: string | null) {
  if (!playerId || !ref) return;
  const already = await read((db) => !db.players[playerId] || !!db.players[playerId].ref);
  if (already) return;
  await mutate((db) => {
    const p = db.players[playerId];
    if (p && !p.ref) p.ref = { id: ref, at: Date.now() };
  });
}

/** The partner a checkout belongs to: the player's own tag first, else the link they came through just now. */
export async function checkoutPartner(playerId: string): Promise<{ ref: string; discountCode: string | null } | null> {
  const tagged = partnerId(await read((db) => db.players[playerId]?.ref?.id));
  const ref = tagged ?? (await refFromCookie());
  if (!ref) return null;
  if (!tagged) await tagPlayer(playerId, ref);
  return { ref, discountCode: PARTNERS[ref].discountCode };
}

/** A visit through a partner's link (counted by the page in the browser, so link previews and bots that don't run it aren't). */
const recentClicks = new Map<string, number>();
export async function countClick(ref: unknown, visitor: string) {
  const id = partnerId(ref);
  if (!id) return { ok: false };
  const k = `${id}:${visitor}`, now = Date.now();
  if (now - (recentClicks.get(k) ?? 0) < 30 * 60_000) return { ok: true }; // the same visitor within half an hour counts once
  recentClicks.set(k, now);
  if (recentClicks.size > 5000) recentClicks.clear();
  await mutate((db) => { const days = (db.partnerClicks[id] ??= {}); const d = dateKey(now); days[d] = (days[d] ?? 0) + 1; });
  return { ok: true };
}

interface TxnLike {
  id: string; subscriptionId: string | null; customData: unknown; currencyCode: string;
  details: { totals: { total: string; earnings: string | null } | null } | null;
}
/** A completed Paddle payment: credit it to its partner (from the checkout's custom data, or the subscription's). Once per transaction. */
export async function recordPartnerSale(txn: TxnLike, plan: PayoutPlan | null) {
  await mutate((db) => {
    if (db.partnerSales[txn.id]) return;
    const data = (txn.customData ?? {}) as { ref?: unknown; playerId?: unknown };
    const sub = txn.subscriptionId ? db.paddleSubscriptions[txn.subscriptionId] : undefined;
    const ref = partnerId(data.ref) ?? partnerId(sub?.ref);
    if (!ref) return;
    const totals = txn.details?.totals;
    db.partnerSales[txn.id] = {
      ref, transactionId: txn.id, subscriptionId: txn.subscriptionId, at: Date.now(), plan,
      playerId: typeof data.playerId === "string" ? data.playerId : sub?.playerId ?? null,
      currency: txn.currencyCode, total: Number(totals?.total ?? 0), earnings: totals?.earnings != null ? Number(totals.earnings) : null,
    };
  });
}
/** A fully refunded payment no longer counts for its partner (it stays listed, marked refunded). */
export async function refundPartnerSale(transactionId: string) {
  await mutate((db) => { const s = db.partnerSales[transactionId]; if (s) s.refunded = true; });
}

/** What a payment's share is worked out on: its plan's PAYOUT_BASE, or the old $30 base for Founder's Passes sold before the price cut. */
const baseOf = (s: PartnerSaleRec & { plan: PayoutPlan }) =>
  s.plan === "lifetime" && s.at < FOUNDER_PRICE_CUT_AT ? PAYOUT_BASE_LIFETIME_BEFORE_CUT : PAYOUT_BASE[s.plan];
/** The partner's cut of one payment, in US cents (rounded to the cent). */
const shareOf = (s: PartnerSaleRec, share: number | null) => (share && s.plan ? Math.round(baseOf({ ...s, plan: s.plan }) * share) : 0);

export interface PartnerSale { at: number; player?: string; plan: PayoutPlan | null; renewal: boolean; refunded: boolean; currency: string; total: number; earnings: number | null; share: number }
export interface PartnerStats {
  id: string; name: string; discountCode: string | null; share: number | null; link: string;
  clicks: number; clicksToday: number; players: number; subscribers: number; payments: number;
  /** The partner's cut of every payment that counts, in US cents, overall and by month ("2026-11"). */
  owed: number; months: { month: string; payments: number; owed: number }[];
  /** What customers paid (discount applied, tax included) and what reached you after Paddle's fees, by currency (admin only). */
  revenue?: Record<string, { total: number; earnings: number }>;
  sales: PartnerSale[];
}
function stats(id: string, origin: string, admin: boolean): Promise<PartnerStats> {
  const p = PARTNERS[id];
  return read((db) => {
    const players = Object.values(db.players).filter((pl) => pl.ref?.id === id);
    const recs = Object.values(db.partnerSales).filter((s) => s.ref === id).sort((a, b) => b.at - a.at);
    const firstOfSub = new Map<string, number>();
    for (const s of [...recs].reverse()) if (s.subscriptionId && !firstOfSub.has(s.subscriptionId)) firstOfSub.set(s.subscriptionId, s.at);
    const counted = recs.filter((s) => !s.refunded);
    const months = new Map<string, { payments: number; owed: number }>();
    for (const s of counted) {
      const m = new Date(s.at).toISOString().slice(0, 7), row = months.get(m) ?? { payments: 0, owed: 0 };
      row.payments++; row.owed += shareOf(s, p.share); months.set(m, row);
    }
    const revenue: Record<string, { total: number; earnings: number }> = {};
    for (const s of counted) { const r = (revenue[s.currency] ??= { total: 0, earnings: 0 }); r.total += s.total; r.earnings += s.earnings ?? 0; }
    const clicks = db.partnerClicks[id] ?? {};
    return {
      id, name: p.name, discountCode: p.discountCode, share: p.share, link: `${origin}/?ref=${id}`,
      clicks: Object.values(clicks).reduce((a, b) => a + b, 0), clicksToday: clicks[dateKey()] ?? 0,
      players: players.length,
      subscribers: players.filter((pl) => isActive(pl.subscription) || !!pl.lifetime).length,
      payments: counted.length,
      owed: counted.reduce((a, s) => a + shareOf(s, p.share), 0),
      months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, v]) => ({ month, ...v })),
      ...(admin ? { revenue } : {}),
      sales: recs.slice(0, 200).map((s) => ({
        at: s.at, plan: s.plan ?? null, refunded: !!s.refunded, currency: s.currency, total: s.total,
        earnings: admin ? s.earnings : null, share: s.refunded ? 0 : shareOf(s, p.share),
        renewal: !!s.subscriptionId && firstOfSub.get(s.subscriptionId) !== s.at,
        // players' names stay with the admin; partners see payments only
        ...(admin ? { player: (s.playerId && db.players[s.playerId]?.name) || "—" } : {}),
      })),
    };
  });
}

/** /admin/partners: every partner, with what each payment earned and who made it. */
export async function partnerReport(origin: string): Promise<PartnerStats[]> {
  return Promise.all(Object.keys(PARTNERS).map((id) => stats(id, origin, true)));
}

/** A partner's own page (/partner/<id>?key=…): their numbers only, if the key matches PARTNER_KEY_<ID> on the server. */
export async function partnerPage(idRaw: unknown, key: unknown, origin: string): Promise<PartnerStats> {
  const id = partnerId(idRaw), secret = id ? process.env[partnerKeyEnv(id)] ?? "" : "";
  const given = typeof key === "string" ? key : "";
  const ok = !!id && secret.length >= 12 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) throw new GameError(404, "This partner page doesn't exist. Check the link you were sent.");
  return stats(id!, origin, false);
}
