import "server-only";
import { TIER_BY_ID, type RarityId, type TopAnswer } from "@/lib/shared";
import { rng } from "./daily";
import type { CompiledQuestion } from "./kb/matcher";
import type { PlayRec } from "./store";

/**
 * Scoring uses fixed tiers. Every accepted answer has a rarity tier decided in advance (src/server/kb/tiers.ts:
 * familiarity data, the curated answer list and editorial review), and an admin can correct a tier at
 * /admin/questions. The same answer always scores the same, however many players give it. A daily answer's
 * tier is saved with the answer when it is submitted, so later corrections never change a score already given.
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

// ---------------- Legacy crowd scoring ----------------
//
// Before fixed tiers, rarity was an answer's share of that day's correct answers, padded with 400 simulated
// answers while a day had fewer than 100 real players. It is kept only to freeze the scores of games played
// under that system (service.ts: freezeLegacyScores), so past results and leaderboards don't change.

const LEGACY_SIMULATED_SIZE = 400;
const LEGACY_SIMULATED_UNTIL = Number(process.env.RABONA_SIMULATED_UNTIL ?? 100);
const LEGACY_SIMULATION = process.env.RABONA_SIMULATED_BASELINE !== "off";
const LEGACY_THRESHOLDS: [number, RarityId][] = [[0.2, "common"], [0.08, "unusual"], [0.03, "rare"], [0.01, "very_rare"]];

function legacySimulated(date: string, q: CompiledQuestion): Map<string, number> {
  const rand = rng(`sim:${date}:${q.id}`);
  const total = q.answers.reduce((s, a) => s + a.weight, 0);
  const counts = new Map<string, number>();
  for (let i = 0; i < LEGACY_SIMULATED_SIZE; i++) {
    let r = rand() * total;
    for (const a of q.answers) {
      r -= a.weight;
      if (r <= 0) {
        counts.set(a.key, (counts.get(a.key) ?? 0) + 1);
        break;
      }
    }
  }
  return counts;
}

/** The crowd-based tier an answer had under the old system, given everyone who answered that day. */
export function legacyTiers(date: string, qIndex: number, q: CompiledQuestion, plays: PlayRec[]) {
  const crowd = crowdFor(qIndex, plays);
  const simOn = LEGACY_SIMULATION && plays.length < LEGACY_SIMULATED_UNTIL;
  const sim = simOn ? legacySimulated(date, q) : new Map<string, number>();
  const total = crowd.realTotal + (simOn ? LEGACY_SIMULATED_SIZE : 0);
  return (key: string): RarityId => {
    const same = (crowd.real.get(key) ?? 0) - 1 + (sim.get(key) ?? 0);
    if (same <= 0) return "one_in_a_million";
    const share = (same + 1) / Math.max(1, total);
    return LEGACY_THRESHOLDS.find(([min]) => share >= min)?.[1] ?? "legendary";
  };
}
