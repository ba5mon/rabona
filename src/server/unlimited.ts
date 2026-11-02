import "server-only";
import {
  QUESTION_SECONDS, QUESTIONS_PER_DAY, type AnswerReveal, type Category, type ServedQuestion, type UnlimitedInfo,
} from "@/lib/shared";
import { requireSubscriber, isActive } from "./billing";
import { SCHEDULE_AHEAD, loadChallenges, questionsFor } from "./challenges";
import { addDays, dateKey } from "./daily";
import { syncGenerated } from "./kb/generated";
import { COMPILED, matchAnswer } from "./kb/matcher";
import { SIMULATED_SIZE, SIMULATED_UNTIL, SIMULATION_ENABLED, scoreAnswer, simulatedCounts, type Pool } from "./scoring";
import { GameError, ensurePlayer } from "./service";
import { mutate, read, type UnlimitedState } from "./store";

/**
 * Unlimited mode: endless sets of seven, for subscribers. Unranked by construction: answers are
 * stored in player.unlimited and db.unlimitedAnswers, never in db.plays (the only source for
 * leaderboards, streaks and daily stats).
 */

const DURATION_MS = QUESTION_SECONDS * 1000;
const GRACE_MS = 2500;
/**
 * Daily questions stay out of Unlimited, so practice can't spoil a matchday or replay one:
 * the days already scheduled ahead (today included) are always blocked, plus the most recent past
 * days, up to 30, as long as at least MIN_FREE_SHARE of the bank stays available for Unlimited.
 * With a small bank that's about a week; it grows to the full month as more questions are approved.
 */
const RECENT_DAYS_MAX = 30;
const MIN_FREE_SHARE = 0.4;

const fresh = (): UnlimitedState => ({
  current: null, setIndex: 0, setPoints: 0, seen: [], answered: 0, correct: 0, points: 0, sets: 0, bestSet: 0,
});

async function protectedIds(): Promise<Set<string>> {
  const today = dateKey();
  const upcoming = Array.from({ length: SCHEDULE_AHEAD }, (_, i) => addDays(today, i));
  const past = Array.from({ length: RECENT_DAYS_MAX }, (_, i) => addDays(today, -(i + 1)));
  await loadChallenges([...upcoming, ...past]);
  const blocked = new Set(upcoming.flatMap((d) => questionsFor(d)).map((q) => q.id));
  const cap = Math.floor(COMPILED.size * (1 - MIN_FREE_SHARE));
  for (const d of past) {
    const ids = questionsFor(d).map((q) => q.id).filter((id) => !blocked.has(id));
    if (blocked.size + ids.length > cap) break;
    ids.forEach((id) => blocked.add(id));
  }
  return blocked;
}

function pool(qid: string, counts: Record<string, number> | undefined): Pool {
  const real = new Map(Object.entries(counts ?? {}));
  const realTotal = [...real.values()].reduce((a, b) => a + b, 0);
  const simIncluded = SIMULATION_ENABLED && realTotal < SIMULATED_UNTIL;
  return {
    real, realTotal, simIncluded,
    sim: simIncluded ? simulatedCounts("unlimited", COMPILED.get(qid)!) : new Map(),
    simTotal: simIncluded ? SIMULATED_SIZE : 0,
  };
}

export async function unlimitedInfo(playerId: string): Promise<UnlimitedInfo> {
  await ensurePlayer(playerId);
  const blocked = await protectedIds();
  return read((db) => {
    const p = db.players[playerId];
    const u = p.unlimited ?? fresh();
    return {
      subscribed: isActive(p.subscription),
      signedIn: !!p.account,
      setIndex: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setIndex,
      setPoints: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setPoints,
      setGoals: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setGoals ?? 0,
      stats: { answered: u.answered, correct: u.correct, points: u.points, sets: u.sets, bestSet: u.bestSet },
      available: COMPILED.size - blocked.size,
    };
  });
}

export async function unlimitedNext(playerId: string, category: Category | null): Promise<ServedQuestion> {
  await requireSubscriber(playerId);
  const blocked = await protectedIds();
  return mutate((db) => {
    const p = db.players[playerId];
    const u = (p.unlimited ??= fresh());
    const now = Date.now();

    if (u.current && !u.current.answered) {
      if (now - u.current.servedAt <= DURATION_MS + GRACE_MS) {
        const q = COMPILED.get(u.current.qid)!;
        return serve(q.id, u.setIndex, u.current.servedAt, now);
      }
      // Abandoned mid-clock: counts as a miss.
      u.answered++;
      advance(u, 0);
    }
    if (u.setIndex >= QUESTIONS_PER_DAY) {
      u.setIndex = 0;
      u.setPoints = 0;
      u.setGoals = 0;
    }

    let candidates = [...COMPILED.values()].filter((q) => !blocked.has(q.id) && (!category || q.category === category));
    if (!candidates.length) throw new GameError(404, "No questions available in that category right now.");
    const seen = new Set(u.seen);
    let unseen = candidates.filter((q) => !seen.has(q.id));
    if (!unseen.length) {
      // Cycled through everything: start over for this pool.
      u.seen = u.seen.filter((id) => !candidates.some((q) => q.id === id));
      unseen = candidates;
    }
    candidates = unseen;
    const q = candidates[Math.floor(Math.random() * candidates.length)];
    u.seen.push(q.id);
    u.current = { qid: q.id, servedAt: now, answered: false };
    return serve(q.id, u.setIndex, now, now);
  });
}

function serve(qid: string, index: number, servedAt: number, now: number): ServedQuestion {
  const q = COMPILED.get(qid)!;
  return {
    index, text: q.text, category: q.category, difficulty: q.difficulty,
    remainingMs: Math.max(0, servedAt + DURATION_MS - now), durationMs: DURATION_MS,
  };
}

function advance(u: UnlimitedState, points: number) {
  u.setPoints += points;
  u.setIndex++;
  if (u.current) u.current.answered = true;
  if (u.setIndex >= QUESTIONS_PER_DAY) {
    u.sets++;
    u.bestSet = Math.max(u.bestSet, u.setPoints);
  }
}

export async function unlimitedAnswer(playerId: string, rawInput: string): Promise<AnswerReveal> {
  await requireSubscriber(playerId);
  await syncGenerated(); // the open question may be a generated one (e.g. after a restart)
  const raw = String(rawInput ?? "").slice(0, 80).trim();
  return mutate((db) => {
    const u = db.players[playerId].unlimited;
    if (!u?.current || u.current.answered) throw new GameError(409, "No open question. Fetch the next one.");
    const q = COMPILED.get(u.current.qid)!;
    const index = u.setIndex;
    const late = Date.now() - u.current.servedAt > DURATION_MS + GRACE_MS;
    const match = !late && raw ? matchAnswer(q, raw) : null;

    let s: ReturnType<typeof scoreAnswer> | null = null;
    let pl = pool(q.id, db.unlimitedAnswers[q.id]);
    if (match) {
      const counts = (db.unlimitedAnswers[q.id] ??= {});
      counts[match.key] = (counts[match.key] ?? 0) + 1;
      pl = pool(q.id, counts);
      s = scoreAnswer(pl, match.key);
    }
    u.answered++;
    if (match) {
      u.correct++;
      u.setGoals = (u.setGoals ?? 0) + 1;
    }
    u.points += s?.points ?? 0;
    advance(u, s?.points ?? 0);
    return {
      index, submitted: raw, correct: !!match, timedOut: late || !raw, matched: match?.display ?? null,
      rarity: s?.rarity ?? null, points: s?.points ?? 0, sameRealCount: s?.realSame ?? 0,
      realValidCount: pl.realTotal, simulatedIncluded: pl.simIncluded, share: s?.share ?? 0,
      done: u.setIndex >= QUESTIONS_PER_DAY,
    };
  });
}
