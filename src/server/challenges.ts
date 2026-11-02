import "server-only";
import { QUESTIONS_PER_DAY } from "@/lib/shared";
import { addDays, challengeNumber, dateKey, rng, rotationFor } from "./daily";
import { syncGenerated } from "./kb/generated";
import { COMPILED, type CompiledQuestion } from "./kb/matcher";
import { mutate, type ChallengeRec } from "./store";

/**
 * The daily schedule. A day's seven questions are generated once and saved. From then on every
 * player and every request reads that saved list, so all players always get identical questions,
 * and editing the question bank can never change a day that's already scheduled.
 *
 * The schedule runs SCHEDULE_AHEAD days ahead (today included) and rolls forward by itself at the
 * 00:00 UTC reset: the first request of a new day schedules the next one. No cron job needed.
 *
 * Each new day takes the least-recently-used questions, spread across categories, so a question
 * can't reappear until roughly every other question in the bank has had a turn.
 */
export const SCHEDULE_AHEAD = 3;
const GENERATOR_VERSION = 2;
const CANDIDATE_POOL = QUESTIONS_PER_DAY * 3;

const g = globalThis as { __rabonaChallengesV2?: Map<string, string[]> };
const cache = (g.__rabonaChallengesV2 ??= new Map<string, string[]>());

type Challenges = Record<string, ChallengeRec>;

/** Pick seven questions for `date` from the bank, given everything scheduled before it. */
function generate(challenges: Challenges, date: string): string[] {
  const lastUsed = new Map<string, string>();
  for (const [d, rec] of Object.entries(challenges)) {
    if (d >= date) continue;
    for (const id of rec.questionIds) if ((lastUsed.get(id) ?? "") < d) lastUsed.set(id, d);
  }
  const rand = rng(`rabona-day-${date}`);
  const ranked = [...COMPILED.values()]
    .map((q) => ({ q, last: lastUsed.get(q.id) ?? "", r: rand() }))
    .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.r - b.r))
    .slice(0, CANDIDATE_POOL)
    .map((x) => x.q);
  const picked: CompiledQuestion[] = [];
  for (const maxPerCategory of [1, 2, QUESTIONS_PER_DAY]) {
    for (const q of ranked) {
      if (picked.length === QUESTIONS_PER_DAY) break;
      if (picked.includes(q)) continue;
      if (picked.filter((p) => p.category === q.category).length >= maxPerCategory) continue;
      picked.push(q);
    }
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
    const q = COMPILED.get(id);
    if (!q) throw new Error(`Question "${id}" is scheduled on ${date} but missing from the bank. Retire questions only after their scheduled days have passed.`);
    return q;
  });
}
