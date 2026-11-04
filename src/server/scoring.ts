import "server-only";
import { TIER_BY_ID, type RarityId, type TopAnswer } from "@/lib/shared";
import type { CompiledQuestion } from "./kb/matcher";
import type { PlayRec } from "./store";

/**
 * Scoring uses fixed tiers. Every accepted answer has a rarity tier decided in advance (src/server/kb/tiers.ts:
 * familiarity data, the curated answer list and editorial review), and an admin can correct a tier at
 * /admin/tiers. The same answer always scores the same, however many players give it. A daily answer's
 * tier is saved with the answer when it is submitted, so later corrections never change a score already given.
 * (Games from before fixed tiers were rescored once with them: service.ts, rescoreWithFixedTiers.)
 *
 * What players actually answered is still counted, but only for display ("12% of players gave this").
 */

/** Admin corrections, from db.tierOverrides: question id → answer key → tier. */
export type TierOverrides = Record<string, Record<string, RarityId>>;

export function tierOf(q: CompiledQuestion, key: string, overrides?: TierOverrides): RarityId {
  return overrides?.[q.id]?.[key] ?? q.answers.find((a) => a.key === key)?.tier ?? "common";
}

export function scoreFixed(q: CompiledQuestion, key: string, overrides?: TierOverrides) {
  const rarity = tierOf(q, key, overrides);
  return { rarity, points: TIER_BY_ID[rarity].points };
}

// ---------------- What players answered (display only) ----------------

const RANK: Record<RarityId, number> = { common: 0, unusual: 1, rare: 2, very_rare: 3, legendary: 4, one_in_a_million: 5 };

export interface Crowd {
  real: Map<string, number>;
  realTotal: number;
}

export function crowdFor(qIndex: number, plays: PlayRec[]): Crowd {
  const real = new Map<string, number>();
  let realTotal = 0;
  for (const p of plays) {
    const a = p.answers[qIndex];
    if (a?.key) {
      real.set(a.key, (real.get(a.key) ?? 0) + 1);
      realTotal++;
    }
  }
  return { real, realTotal };
}

/** Other players who gave this answer, and its share of all correct answers (this player's answer included). */
export function crowdShare(crowd: Crowd, key: string, includesSelf = true) {
  const realSame = (crowd.real.get(key) ?? 0) - (includesSelf ? 1 : 0);
  const total = crowd.realTotal + (includesSelf ? 0 : 1);
  return { realSame: Math.max(0, realSame), share: (realSame + 1) / Math.max(1, total) };
}

export function topAnswers(crowd: Crowd, q: CompiledQuestion, overrides?: TierOverrides, limit = 6): TopAnswer[] {
  const total = Math.max(1, crowd.realTotal);
  return q.answers
    .map((a) => {
      const real = crowd.real.get(a.key) ?? 0;
      return { answer: a.display, real, share: real / total, rarity: tierOf(q, a.key, overrides) };
    })
    .filter((a) => a.real > 0)
    .sort((a, b) => b.real - a.real)
    .slice(0, limit);
}

/** The rarest answer players actually gave: highest tier, then fewest players, then furthest down the list. */
export function rarestGiven(crowd: Crowd, q: CompiledQuestion, overrides?: TierOverrides) {
  let best: { answer: string; rarity: RarityId; real: number; i: number } | null = null;
  q.answers.forEach((a, i) => {
    const real = crowd.real.get(a.key) ?? 0;
    if (!real) return;
    const rarity = tierOf(q, a.key, overrides);
    if (!best || RANK[rarity] > RANK[best.rarity] || (RANK[rarity] === RANK[best.rarity] && (real < best.real || (real === best.real && i > best.i)))) {
      best = { answer: a.display, rarity, real, i };
    }
  });
  if (!best) return null;
  const { answer, rarity, real } = best;
  return { answer, rarity, real };
}

/** Up to `limit` answers from the top tiers (Rare and above) that nobody gave, rarest first. */
export function deepCuts(crowd: Crowd, q: CompiledQuestion, overrides?: TierOverrides, limit = 3) {
  return q.answers
    .map((a, i) => ({ answer: a.display, rarity: tierOf(q, a.key, overrides), i, given: crowd.real.get(a.key) ?? 0 }))
    .filter((a) => !a.given && RANK[a.rarity] >= RANK.rare)
    .sort((a, b) => RANK[b.rarity] - RANK[a.rarity] || b.i - a.i)
    .slice(0, limit)
    .map(({ answer, rarity }) => ({ answer, rarity }));
}
