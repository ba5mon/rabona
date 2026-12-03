/**
 * The pack giveaway (/pack): every signed-in player opens one pack of three player cards, once. The best pack
 * (highest total rating; a tie goes to whoever opened first) wins 3 months of RABONA Unlimited.
 * To run another one later, give it a new id and dates: the packs of earlier ids stay stored on the players.
 */
export const PACK = {
  id: "dec-2026",
  closesAt: Date.parse("2026-12-10T23:59:59Z"),
  closesLabel: "10 Dec 2026, 23:59 UTC",
  prize: "3 months of RABONA Unlimited",
};

export type Card = { n: string; r: number };
export type Tier = "icon" | "gold" | "silver" | "bronze";
export const tierOf = (r: number): Tier => (r >= 90 ? "icon" : r >= 80 ? "gold" : r >= 70 ? "silver" : "bronze");
export const TIER_LABEL: Record<Tier, string> = { icon: "Icon", gold: "Gold", silver: "Silver", bronze: "Bronze" };

/** What /api/pack returns. */
export interface PackView {
  open: boolean;            // can packs still be opened?
  closesAt: number;
  signedIn: boolean;
  pack: { cards: Card[]; total: number; code: string; at: number; ig: string | null } | null;
  opened: number;           // how many packs have been opened so far
  odds: { tiers: Record<Tier, number>; anyIcon: number; best: Card[] }; // % per card by tier, % of packs with an Icon, the top cards
}
