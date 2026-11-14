import "server-only";
import { RARITY_TIERS, type Category, type RarityId } from "@/lib/shared";
import { loadChallenges, questionsFor } from "./challenges";
import { addDays, challengeNumber, dateKey, isValidDateKey } from "./daily";
import { getQuestion } from "./kb/bank";
import { syncGenerated } from "./kb/generated";
import { COMPILED } from "./kb/matcher";
import { GameError } from "./service";
import { mutate, read } from "./store";
import { rescoreQuestion } from "./rescore";

/** Admin view of the fixed rarity tiers (/admin/tiers): one day's seven questions at a time, each answer's tier, corrections. */

export interface TierQuestion { id: string; text: string; category: Category; answers: number; corrected: number }
export interface TierAnswer {
  key: string;
  display: string;
  views: number | null; // yearly Wikipedia views behind the computed tier
  source: "familiarity" | "list" | "review";
  computed: RarityId; // from familiarity data, list order and tier-overrides.ts
  override: RarityId | null; // admin correction (wins over computed)
}

export interface TierDay {
  date: string; number: number; when: "past" | "today" | "ahead";
  prev: string | null; next: string | null; // neighbouring scheduled days
  questions: (TierQuestion & { index: number })[];
}

/** The seven questions of one day (tomorrow by default), with the days before and after it for navigation. */
export async function tierDay(date?: unknown): Promise<TierDay> {
  const today = dateKey();
  await loadChallenges([today]);
  const { first, last, overrides } = await read((db) => {
    const days = Object.keys(db.challenges).sort();
    return { first: days[0] ?? today, last: days[days.length - 1] ?? today, overrides: db.tierOverrides };
  });
  let d = typeof date === "string" && isValidDateKey(date) ? date : addDays(today, 1);
  if (d < first) d = first;
  if (d > last) d = last;
  await loadChallenges([d]);
  return {
    date: d, number: challengeNumber(d), when: d < today ? "past" : d === today ? "today" : "ahead",
    prev: d > first ? addDays(d, -1) : null, next: d < last ? addDays(d, 1) : null,
    questions: questionsFor(d).map((q, index) => ({
      index, id: q.id, text: q.text, category: q.category, answers: q.answers.length,
      corrected: Object.keys(overrides[q.id] ?? {}).length,
    })),
  };
}

export async function tierQuestions(): Promise<TierQuestion[]> {
  await syncGenerated();
  const overrides = await read((db) => db.tierOverrides);
  return [...COMPILED.values()].map((q) => ({
    id: q.id, text: q.text, category: q.category, answers: q.answers.length,
    corrected: Object.keys(overrides[q.id] ?? {}).length,
  }));
}

export async function questionTiers(id: string): Promise<{ id: string; text: string; answers: TierAnswer[] }> {
  await syncGenerated();
  const q = getQuestion(id); // hand-written, harvested, daily reserve or Unlimited bank
  if (!q) throw new GameError(404, "Question not found.");
  const fixes = await read((db) => db.tierOverrides[id] ?? {});
  return {
    id, text: q.text,
    answers: q.answers.map((a) => ({
      key: a.key, display: a.display, views: a.views, source: a.tierSource, computed: a.tier, override: fixes[a.key] ?? null,
    })),
  };
}

/**
 * Set (or with `tier` null, clear) an admin correction. Answers already given with that answer on daily games get the
 * new tier too, up or down (owner's choice, 14 Nov 2026), and the tables follow at once.
 */
export async function setTier(id: string, key: unknown, tier: unknown) {
  await syncGenerated();
  const q = getQuestion(id);
  if (!q) throw new GameError(404, "Question not found.");
  if (typeof key !== "string" || !q.answers.some((a) => a.key === key)) throw new GameError(400, "Unknown answer.");
  if (tier !== null && !RARITY_TIERS.some((t) => t.id === tier)) throw new GameError(400, "Unknown tier.");
  await mutate((db) => {
    const fixes = (db.tierOverrides[id] ??= {});
    if (tier === null) delete fixes[key];
    else fixes[key] = tier as RarityId;
    if (!Object.keys(fixes).length) delete db.tierOverrides[id];
  });
  const changed = await rescoreQuestion(id, (k) => k === key);
  if (changed) console.log(`[rabona] tier of ${key} (${id}) changed: ${changed} answers already given re-scored`);
  return questionTiers(id);
}
