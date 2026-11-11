import "server-only";
import { cookies } from "next/headers";
import { PARTNERS, REF_COOKIE, partnerId } from "@/lib/partners";
import { mutate, read } from "./store";
import { isActive } from "./access";

/**
 * Partner links (src/lib/partners.ts): who a partner brought in, and what they paid. A player is tagged once, with
 * the first partner link they came through; their Paddle checkouts carry the partner (custom_data.ref) and open with
 * the partner's discount code; each completed payment, renewals included, is recorded once in db.partnerSales.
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

interface TxnLike {
  id: string; subscriptionId: string | null; customData: unknown; currencyCode: string;
  details: { totals: { total: string; earnings: string | null } | null } | null;
}
/** A completed Paddle payment: credit it to its partner (from the checkout's custom data, or the subscription's). Once per transaction. */
export async function recordPartnerSale(txn: TxnLike) {
  await mutate((db) => {
    if (db.partnerSales[txn.id]) return;
    const data = (txn.customData ?? {}) as { ref?: unknown; playerId?: unknown };
    const sub = txn.subscriptionId ? db.paddleSubscriptions[txn.subscriptionId] : undefined;
    const ref = partnerId(data.ref) ?? partnerId(sub?.ref);
    if (!ref) return;
    const totals = txn.details?.totals;
    db.partnerSales[txn.id] = {
      ref, transactionId: txn.id, subscriptionId: txn.subscriptionId, at: Date.now(),
      playerId: typeof data.playerId === "string" ? data.playerId : sub?.playerId ?? null,
      currency: txn.currencyCode, total: Number(totals?.total ?? 0), earnings: totals?.earnings != null ? Number(totals.earnings) : null,
    };
  });
}
/** A fully refunded payment no longer counts for its partner (it stays listed, marked refunded). */
export async function refundPartnerSale(transactionId: string) {
  await mutate((db) => { const s = db.partnerSales[transactionId]; if (s) s.refunded = true; });
}

export interface PartnerReport {
  id: string; name: string; discountCode: string | null; link: string;
  players: number; subscribers: number; payments: number;
  /** By currency: what customers paid (after the discount, tax included) and what reached you after Paddle's fees and tax. */
  revenue: Record<string, { total: number; earnings: number }>;
  sales: { at: number; player: string; currency: string; total: number; earnings: number | null; refunded: boolean; renewal: boolean }[];
}
/** /admin/partners: per partner, who they brought in and what it earned. */
export async function partnerReport(origin: string): Promise<PartnerReport[]> {
  return read((db) => Object.entries(PARTNERS).map(([id, p]) => {
    const players = Object.values(db.players).filter((pl) => pl.ref?.id === id);
    const sales = Object.values(db.partnerSales).filter((s) => s.ref === id).sort((a, b) => b.at - a.at);
    const firstOfSub = new Map<string, number>();
    for (const s of [...sales].reverse()) if (s.subscriptionId && !firstOfSub.has(s.subscriptionId)) firstOfSub.set(s.subscriptionId, s.at);
    const revenue: PartnerReport["revenue"] = {};
    for (const s of sales) {
      if (s.refunded) continue;
      const r = (revenue[s.currency] ??= { total: 0, earnings: 0 });
      r.total += s.total; r.earnings += s.earnings ?? 0;
    }
    return {
      id, name: p.name, discountCode: p.discountCode, link: `${origin}/?ref=${id}`,
      players: players.length,
      subscribers: players.filter((pl) => isActive(pl.subscription) || !!pl.lifetime).length,
      payments: sales.filter((s) => !s.refunded).length,
      revenue,
      sales: sales.slice(0, 200).map((s) => ({
        at: s.at, player: (s.playerId && db.players[s.playerId]?.name) || "—", currency: s.currency, total: s.total,
        earnings: s.earnings, refunded: !!s.refunded, renewal: !!s.subscriptionId && firstOfSub.get(s.subscriptionId) !== s.at,
      })),
    };
  }));
}
