import "server-only";
import type { RarityId } from "@/lib/shared";
import FAMILIARITY from "./familiarity.json";
import { normalize } from "./normalize";
import { TIER_OVERRIDES } from "./tier-overrides";

/**
 * Fixed rarity tiers. Every accepted answer has its tier decided in advance, the same for every player and
 * every day, from three sources:
 *
 * 1. Familiarity data: how often the answer's English Wikipedia article is read (median month over the last
 *    year, from scripts/familiarity.ts → familiarity.json; harvested questions are measured when fetched). Football fans think first of what they read about.
 * 2. The curated answer list: each question's answers are ordered by the author (or by Wikidata fame for
 *    harvested questions), most familiar first. The order counts for a fifth of the score, and is all there is
 *    when an answer has no article (nicknames, questions not yet measured).
 * 3. Review: tier-overrides.ts (editorial corrections made with AI assistance and a manual pass) and an
 *    admin's own corrections at /admin/questions win over the numbers.
 *
 * Tiers are relative to the question: an answer is compared with the question's most familiar answers, so
 * "Lionel Messi" is Common for the Ballon d'Or and "Allan Simonsen" Legendary. One in a Million goes to the
 * least familiar answers of a question, when they are also obscure in absolute terms.
 * What players actually type never changes a tier.
 */

export type TierSource = "familiarity" | "list" | "review";
export interface AnswerTier { tier: RarityId; views: number | null; source: TierSource; distance: number }

/** How far below the question's reference answer (in log10 of yearly views) each tier starts. */
const STEPS: [number, RarityId][] = [
  [0.3, "common"], // within 2× the reference
  [0.6, "unusual"], // within 4×
  [1.0, "rare"], // within 10×
  [1.5, "very_rare"], // within ~32×
];
/** One in a Million needs at least this distance (~32× less read than the reference) … */
const OIAM_MIN_DISTANCE = 1.5;
/** … and to be among the least familiar answers of the question: this share of it, at least one, at most three. */
const OIAM_SHARE = 0.08;
const ORDER_WEIGHT = 0.2; // how much the curated list order counts next to Wikipedia views
const ZIPF = 1.15; // familiarity drop per list position (log10 units per decade of positions)

type FamFile = Record<string, Record<string, { views: number }>>;
const FAM = FAMILIARITY as FamFile;

/** tier-overrides.ts names answers as listed; matched by normalized key. */
const REVIEWED = new Map(Object.entries(TIER_OVERRIDES).map(([q, m]) => [q, new Map(Object.entries(m).map(([a, t]) => [normalize(a), t]))]));

const tierFor = (d: number): RarityId => STEPS.find(([max]) => d <= max)?.[1] ?? "legendary";

/** Tiers for a question's answers, in list order. `answers` are the compiled answers (normalized keys). */
export function computeTiers(qid: string, answers: { key: string }[], measured?: Record<string, number>): AnswerTier[] {
  const n = answers.length;
  if (!n) return [];
  // Hand-written questions: familiarity.json. Harvested ones bring their own, measured at harvest time.
  const data = FAM[qid];
  const viewsOf = (key: string) => data?.[key]?.views ?? measured?.[key] ?? 0;
  const views = answers.map((a) => (viewsOf(a.key) > 0 ? viewsOf(a.key) : null));
  const known = views.filter((v): v is number => v !== null);
  const top = known.length ? Math.log10(Math.max(...known)) : 0;
  const byOrder = answers.map((_, i) => top - ZIPF * Math.log10(i + 1));

  // Unknown answers sit just below the answer listed above them.
  let prev = top;
  const fam = answers.map((_, i) => {
    if (!known.length) return byOrder[i];
    const v = views[i];
    const f = v !== null ? Math.log10(v) : prev - 0.1;
    prev = f;
    return (1 - ORDER_WEIGHT) * f + ORDER_WEIGHT * byOrder[i];
  });

  // Reference: the k-th most familiar answer, so one runaway superstar doesn't push everyone else down.
  const sorted = [...fam].sort((a, b) => b - a);
  const ref = sorted[Math.min(3, Math.max(1, Math.floor(n / 5))) - 1];
  const dist = fam.map((f) => Math.max(0, ref - f));
  const out: AnswerTier[] = dist.map((d, i) => ({
    tier: tierFor(d), views: views[i], source: known.length && views[i] !== null ? "familiarity" : "list", distance: d,
  }));

  const slots = Math.min(3, Math.max(1, Math.round(n * OIAM_SHARE)));
  [...dist.keys()]
    .sort((a, b) => dist[b] - dist[a])
    .slice(0, slots)
    .filter((i) => dist[i] >= OIAM_MIN_DISTANCE)
    .forEach((i) => (out[i].tier = "one_in_a_million"));

  const fixes = REVIEWED.get(qid);
  if (fixes) answers.forEach((a, i) => { const t = fixes.get(a.key); if (t) out[i] = { ...out[i], tier: t, source: "review" }; });
  return out;
}
