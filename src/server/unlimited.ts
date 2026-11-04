import "server-only";
import {
  QUESTION_SECONDS, QUESTIONS_PER_DAY, type AnswerReveal, type Category, type ServedQuestion, type UnlimitedInfo,
} from "@/lib/shared";
import { requireSubscriber, isActive } from "./billing";
import { SCHEDULE_AHEAD, loadChallenges, questionsFor } from "./challenges";
import { addDays, dateKey } from "./daily";
import { syncGenerated } from "./kb/generated";
import { COMPILED, matchAnswer, type CompiledQuestion } from "./kb/matcher";
import { unlimitedBank } from "./kb/unlimited-bank";
import { crowdShare, scoreFixed, type Crowd } from "./scoring";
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

/** A question by id: the daily bank (incl. approved harvested ones) or the Unlimited-only bank. */
const questionById = (id: string) => COMPILED.get(id) ?? unlimitedBank().get(id);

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

/** What subscribers have answered to a question in Unlimited (display only; points come from fixed tiers). */
function crowd(counts: Record<string, number> | undefined): Crowd {
  const real = new Map(Object.entries(counts ?? {}));
  return { real, realTotal: [...real.values()].reduce((a, b) => a + b, 0) };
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
      available: COMPILED.size - blocked.size + unlimitedBank().size,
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
        const q = questionById(u.current.qid);
        if (q) return serve(q.id, u.setIndex, u.current.servedAt, now);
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

    // Daily-bank questions not protected for the daily game, plus every Unlimited-only question.
    const candidates = [...[...COMPILED.values()].filter((q) => !blocked.has(q.id)), ...unlimitedBank().values()]
      .filter((q) => !category || q.category === category);
    if (!candidates.length) throw new GameError(404, "No questions available in that category right now.");
    const q = pickNext(u, candidates);
    // `seen` is a most-recent-last history without duplicates: a replayed question moves to the end.
    u.seen = u.seen.filter((id) => id !== q.id);
    u.seen.push(q.id);
    if (u.seen.length > SEEN_MAX) u.seen.splice(0, u.seen.length - SEEN_MAX);
    u.current = { qid: q.id, servedAt: now, answered: false };
    return serve(q.id, u.setIndex, now, now);
  });
}

const SEEN_MAX = 1000;

/**
 * Next question: one this player has never had, if any. Once they have had them all, the ones they had longest
 * ago come back first (picked at random among the oldest third), and never one from the set in progress.
 */
/** Exported for tests. */
export function pickNext(u: UnlimitedState, candidates: CompiledQuestion[]): CompiledQuestion {
  const random = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  const lastSeen = new Map(u.seen.map((id, i) => [id, i]));
  const unseen = candidates.filter((q) => !lastSeen.has(q.id));
  if (unseen.length) return random(unseen);
  const thisSet = new Set(u.setIndex > 0 ? u.seen.slice(-u.setIndex) : []);
  const pool = candidates.filter((q) => !thisSet.has(q.id));
  const oldestFirst = (pool.length ? pool : candidates).sort((a, b) => lastSeen.get(a.id)! - lastSeen.get(b.id)!);
  return random(oldestFirst.slice(0, Math.max(1, Math.ceil(oldestFirst.length / 3))));
}

function serve(qid: string, index: number, servedAt: number, now: number): ServedQuestion {
  const q = questionById(qid)!;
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
    const q = questionById(u.current.qid);
    if (!q) throw new GameError(409, "That question is no longer available. Fetch the next one.");
    const index = u.setIndex;
    const late = Date.now() - u.current.servedAt > DURATION_MS + GRACE_MS;
    const match = !late && raw ? matchAnswer(q, raw) : null;

    const s = match ? scoreFixed(q, match.key, db.tierOverrides) : null;
    if (match) {
      const counts = (db.unlimitedAnswers[q.id] ??= {});
      counts[match.key] = (counts[match.key] ?? 0) + 1;
    }
    const cr = crowd(db.unlimitedAnswers[q.id]);
    const c = match ? crowdShare(cr, match.key) : null;
    u.answered++;
    if (match) {
      u.correct++;
      u.setGoals = (u.setGoals ?? 0) + 1;
    }
    u.points += s?.points ?? 0;
    advance(u, s?.points ?? 0);
    return {
      index, submitted: raw, correct: !!match, timedOut: late || !raw, matched: match?.display ?? null,
      rarity: s?.rarity ?? null, points: s?.points ?? 0, sameRealCount: c?.realSame ?? 0,
      realValidCount: cr.realTotal, share: c?.share ?? 0,
      done: u.setIndex >= QUESTIONS_PER_DAY,
    };
  });
}
