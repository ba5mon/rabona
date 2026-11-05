import "server-only";
import { QUESTIONS_PER_DAY } from "@/lib/shared";
import { addDays, challengeNumber, dateKey, rng, rotationFor } from "./daily";
import { syncGenerated } from "./kb/generated";
import { RESERVE_META, familyOf, getQuestion } from "./kb/bank";
import { COMPILED, type CompiledQuestion } from "./kb/matcher";
import { QUESTION_BANK } from "./kb/questions";
import { mutate, read, type ChallengeRec } from "./store";

/**
 * The daily schedule. A day's seven questions are generated once and saved. From then on every
 * player and every request reads that saved list, so all players always get identical questions,
 * and editing the question bank can never change a day that's already scheduled.
 *
 * The schedule runs SCHEDULE_AHEAD days ahead (today included) and rolls forward by itself at the
 * 00:00 UTC reset: the first request of a new day schedules the next one. No cron job needed.
 *
 * Daily questions are never repeated: each new day takes seven questions that have never been a daily question,
 * from the hand-written bank, approved harvested questions and the daily reserve (kb/bank.ts). A day mixes
 * categories and kinds of question (at most two "played for both…" and so on). Once played, a question retires
 * to Unlimited. Only if the never-used pool ran dry would a day fall back to the least-recently-used questions.
 */
export const SCHEDULE_AHEAD = 3;
// 3: never repeat. 4: harvested award and head-coach questions excluded. Unplayed future days from older
// versions are rebuilt.
export const GENERATOR_VERSION = 4;
/** Harvested templates whose Wikidata answer lists are often incomplete (a correct answer would be marked wrong). */
const UNRELIABLE = /^wd-(award|managers)-/;
const CANDIDATE_POOL = QUESTIONS_PER_DAY * 3;

/**
 * The hand-written bank had been used in rotation before daily questions became never-repeated. Each of its
 * questions gets one final daily turn from this date (one a day, mixed in with the reserve), then retires.
 */
export const FINAL_LAP_FROM = "2026-11-05";

interface PoolQuestion { id: string; category: string; difficulty: number; family: string; curated: boolean; hand: boolean }

const HAND = new Set(QUESTION_BANK.map((q) => q.id));
/** Has this question had its (last) daily turn on day `d`? Hand-written ones count only from FINAL_LAP_FROM. */
export const countsAsUsed = (id: string, d: string) => !HAND.has(id) || d >= FINAL_LAP_FROM;

/** Every question that may be a daily question, with what's needed to choose (no compiling). */
function dailyPool(): PoolQuestion[] {
  return [
    ...[...COMPILED.values()].filter((q) => !UNRELIABLE.test(q.id)).map((q) => ({ id: q.id, category: q.category, difficulty: q.difficulty, family: familyOf(q.id, q.category), curated: true, hand: HAND.has(q.id) })),
    // A reserve question that fell under 6 answers in a rebuild stays in the file (it may already be scheduled)
    // but is never picked again.
    ...RESERVE_META.filter((q) => q.answers >= 6).map((q) => ({ id: q.id, category: q.category, difficulty: q.difficulty, family: familyOf(q.id, q.category), curated: false, hand: false })),
  ];
}

/** Ids that have never been a daily question, given the schedule. */
export function unusedDailyIds(challenges: Challenges): string[] {
  const used = new Set(Object.entries(challenges).flatMap(([d, c]) => c.questionIds.filter((id) => countsAsUsed(id, d))));
  return dailyPool().filter((q) => !used.has(q.id)).map((q) => q.id);
}

const g = globalThis as { __rabonaChallengesV2?: Map<string, string[]> };
const cache = (g.__rabonaChallengesV2 ??= new Map<string, string[]>());

type Challenges = Record<string, ChallengeRec>;

/** Pick seven questions for `date`: never used before, varied in category and kind. */
function generate(challenges: Challenges, date: string): string[] {
  const used = new Set<string>();
  const lastUsed = new Map<string, string>();
  for (const [d, rec] of Object.entries(challenges)) {
    if (d === date) continue;
    for (const id of rec.questionIds) {
      if (countsAsUsed(id, d)) used.add(id);
      if ((lastUsed.get(id) ?? "") < d) lastUsed.set(id, d);
    }
  }
  const rand = rng(`rabona-day-${date}`);
  const all = dailyPool().map((q) => ({ q, r: rand() }));
  let ranked = all
    .filter(({ q }) => !used.has(q.id))
    // Hand-picked first (the hand-written bank's final lap in least-recently-used order), then the reserve.
    .sort((a, b) => Number(b.q.curated) - Number(a.q.curated)
      || (a.q.hand && b.q.hand ? ((lastUsed.get(a.q.id) ?? "") < (lastUsed.get(b.q.id) ?? "") ? -1 : (lastUsed.get(a.q.id) ?? "") > (lastUsed.get(b.q.id) ?? "") ? 1 : 0) : 0)
      || a.r - b.r)
    .map((x) => x.q);
  if (ranked.length < QUESTIONS_PER_DAY) {
    // Out of never-used questions (the reserve needs a refill): least recently used instead of no game.
    console.warn(`[rabona] only ${ranked.length} never-used daily questions left for ${date}: reusing old ones`);
    ranked = all
      .sort((a, b) => ((lastUsed.get(a.q.id) ?? "") < (lastUsed.get(b.q.id) ?? "") ? -1 : (lastUsed.get(a.q.id) ?? "") > (lastUsed.get(b.q.id) ?? "") ? 1 : a.r - b.r))
      .slice(0, CANDIDATE_POOL)
      .map((x) => x.q);
  }
  // Kinds from the reserve are rationed in proportion to what's left, so they all last as long as the pool: with
  // 460 "played for both", 324 internationals and 46 goalkeepers left, a day gets about 3.9, 2.7 and 0.4 of them
  // (a fraction becomes a chance, seeded, the same on every server). Hand-picked questions aren't rationed.
  const left = new Map<string, number>();
  for (const q of ranked) if (!q.curated) left.set(q.family, (left.get(q.family) ?? 0) + 1);
  const ration = new Map<string, number>();
  for (const [family, n] of left) {
    const expected = (QUESTIONS_PER_DAY * n) / ranked.length;
    ration.set(family, Math.floor(expected) + (rand() < expected - Math.floor(expected) ? 1 : 0));
  }
  const picked: PoolQuestion[] = [];
  // Strictest mix first (one per category, two per kind), relaxed only when the pool can't fill the day.
  const passes: [number, number, boolean][] = [[1, 2, true], [2, 2, true], [2, 3, true], [3, 3, true], [4, 4, true]];
  for (const [perCategory, perFamily, rationed] of passes) {
    for (const q of ranked) {
      if (picked.length === QUESTIONS_PER_DAY) break;
      if (picked.includes(q)) continue;
      const sameFamily = picked.filter((p) => p.family === q.family).length;
      if (picked.filter((p) => p.category === q.category).length >= perCategory) continue;
      if (sameFamily >= perFamily) continue;
      if (rationed && !q.curated && sameFamily >= (ration.get(q.family) ?? 0)) continue;
      if (q.hand && date >= FINAL_LAP_FROM && picked.some((p) => p.hand)) continue; // final lap: one a day
      picked.push(q);
    }
  }
  // Still short (rounding left the rations under seven): take the kind with the fewest so far that day.
  while (picked.length < QUESTIONS_PER_DAY) {
    const handFull = date >= FINAL_LAP_FROM && picked.some((p) => p.hand);
    const rest = ranked.filter((q) => !picked.includes(q) && !(handFull && q.hand));
    if (!rest.length) break;
    const count = (q: PoolQuestion) => picked.filter((p) => p.family === q.family).length;
    picked.push(rest.reduce((best, q) => (count(q) < count(best) ? q : best)));
  }
  return picked.sort((a, b) => a.difficulty - b.difficulty).map((q) => q.id);
}

/** Load (creating if needed) the challenges for these dates so questionsFor() can read them. */
export async function loadChallenges(dates: string[]): Promise<void> {
  await syncGenerated(); // approved Wikidata questions must be in the bank before scheduling or scoring
  const today = dateKey();
  const horizon = addDays(today, SCHEDULE_AHEAD - 1);
  const want = new Set(dates);
  for (let i = 0; i < SCHEDULE_AHEAD; i++) want.add(addDays(today, i));
  if ([...want].every((d) => cache.has(d))) return;

  await mutate((db) => {
    const ch = db.challenges;
    // Unplayed future days made by an older generator are rebuilt with the current one.
    for (const [d, rec] of Object.entries(ch)) {
      if (d > today && (rec.generator ?? 1) !== GENERATOR_VERSION && !Object.keys(db.plays[d] ?? {}).length) {
        delete ch[d];
        cache.delete(d);
      }
    }
    const stored = Object.keys(ch).sort();
    const first = stored[0] ?? today;
    // Schedule every day from the first scheduled day up to the horizon, in order (fills gaps
    // from quiet periods, so each new day sees the full history before it).
    for (let d = first; d <= horizon; d = addDays(d, 1)) {
      if (ch[d]) continue;
      const playedAlready = Object.keys(db.plays[d] ?? {}).length > 0;
      ch[d] = {
        number: challengeNumber(d),
        // A day that was played before scheduling existed keeps the questions it was played with.
        questionIds: playedAlready ? rotationFor(d).map((q) => q.id) : generate(ch, d),
        createdAt: Date.now(),
        generator: playedAlready ? 1 : GENERATOR_VERSION,
      };
    }
    for (const d of want) {
      if (ch[d]) cache.set(d, ch[d].questionIds);
      // Before the first scheduled day (history only): the original rotation, not saved.
      else if (d < first) cache.set(d, rotationFor(d).map((q) => q.id));
    }
  });
}

/** The seven questions for a date. Call loadChallenges([date]) first (all service entry points do). */
export function questionsFor(date: string): CompiledQuestion[] {
  const ids = cache.get(date);
  if (!ids) throw new Error(`Challenge for ${date} not loaded`);
  if (ids.length !== QUESTIONS_PER_DAY) throw new Error(`Challenge for ${date} is malformed`);
  return ids.map((id) => {
    const q = getQuestion(id);
    if (!q) throw new Error(`Question "${id}" is scheduled on ${date} but missing from the bank. Retire questions only after their scheduled days have passed.`);
    return q;
  });
}

/** How many never-used daily questions are left, for the admin page's low-stock warning. */
export async function dailyStock(): Promise<{ unused: number; days: number; low: boolean }> {
  await loadChallenges([]);
  const unused = await read((db) => unusedDailyIds(db.challenges).length);
  const days = Math.floor(unused / QUESTIONS_PER_DAY);
  return { unused, days, low: days < 60 };
}
