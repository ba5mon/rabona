import "server-only";
import { TIER_BY_ID, type RarityId, type TopAnswer } from "@/lib/shared";
import { rng } from "./daily";
import type { CompiledQuestion } from "./kb/matcher";
import type { PlayRec } from "./store";

/**
 * Rarity is decided purely by answer frequency.
 *
 * Pool = valid answers from real players for that date+question, plus — while a day has fewer than
 * SIMULATED_UNTIL real players — a deterministic simulated baseline of SIMULATED_SIZE answers drawn
 * from each question's popularity curve. Simulated answers are labelled everywhere they appear and
 * never show up on leaderboards or in player counts.
 */
export const SIMULATED_SIZE = 400;
export const SIMULATED_UNTIL = Number(process.env.RABONA_SIMULATED_UNTIL ?? 100);
export const SIMULATION_ENABLED = process.env.RABONA_SIMULATED_BASELINE !== "off";

const THRESHOLDS: [number, RarityId][] = [
  [0.2, "common"],
  [0.08, "unusual"],
  [0.03, "rare"],
  [0.01, "very_rare"],
];

export function tierForShare(share: number, othersWithSame: number): RarityId {
  if (othersWithSame <= 0) return "one_in_a_million";
  for (const [min, id] of THRESHOLDS) if (share >= min) return id;
  return "legendary";
}

const simCache = new Map<string, Map<string, number>>();

export function simulatedCounts(date: string, q: CompiledQuestion): Map<string, number> {
  const cacheKey = `${date}:${q.id}`;
  const hit = simCache.get(cacheKey);
  if (hit) return hit;
  const rand = rng(`sim:${cacheKey}`);
  const total = q.answers.reduce((s, a) => s + a.weight, 0);
  const counts = new Map<string, number>();
  for (let i = 0; i < SIMULATED_SIZE; i++) {
    let r = rand() * total;
    for (const a of q.answers) {
      r -= a.weight;
      if (r <= 0) {
        counts.set(a.key, (counts.get(a.key) ?? 0) + 1);
        break;
      }
    }
  }
  simCache.set(cacheKey, counts);
  return counts;
}

export interface Pool {
  real: Map<string, number>;
  realTotal: number;
  sim: Map<string, number>;
  simTotal: number;
  simIncluded: boolean;
}

export function buildPool(date: string, qIndex: number, q: CompiledQuestion, plays: PlayRec[]): Pool {
  const real = new Map<string, number>();
  let realTotal = 0;
  for (const p of plays) {
    const a = p.answers[qIndex];
    if (a?.key) {
      real.set(a.key, (real.get(a.key) ?? 0) + 1);
      realTotal++;
    }
  }
  const realPlayers = plays.length;
  const simIncluded = SIMULATION_ENABLED && realPlayers < SIMULATED_UNTIL;
  const sim = simIncluded ? simulatedCounts(date, q) : new Map<string, number>();
  const simTotal = simIncluded ? SIMULATED_SIZE : 0;
  return { real, realTotal, sim, simTotal, simIncluded };
}

/** Score one valid answer. `includesSelf` = the pool's real counts already contain this player's answer. */
export function scoreAnswer(pool: Pool, key: string, includesSelf = true) {
  const realSame = (pool.real.get(key) ?? 0) - (includesSelf ? 1 : 0);
  const simSame = pool.sim.get(key) ?? 0;
  const total = pool.realTotal + pool.simTotal + (includesSelf ? 0 : 1);
  const share = (realSame + simSame + 1) / Math.max(1, total);
  const rarity = tierForShare(share, realSame + simSame);
  return { rarity, points: TIER_BY_ID[rarity].points, share, realSame };
}

export function topAnswers(pool: Pool, q: CompiledQuestion, limit = 6): TopAnswer[] {
  const total = Math.max(1, pool.realTotal + pool.simTotal);
  return q.answers
    .map((a) => {
      const real = pool.real.get(a.key) ?? 0;
      const simulated = pool.sim.get(a.key) ?? 0;
      const share = (real + simulated) / total;
      return { answer: a.display, real, simulated, share, rarity: tierForShare(share, real + simulated - 1) };
    })
    .filter((a) => a.real + a.simulated > 0)
    .sort((a, b) => b.real + b.simulated - (a.real + a.simulated))
    .slice(0, limit);
}
