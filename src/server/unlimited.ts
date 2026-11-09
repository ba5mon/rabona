import "server-only";
import { localizeQuestion, requestLang } from "./question-i18n";
import type { Lang } from "@/lib/i18n";
import {
  QUESTION_SECONDS, QUESTIONS_PER_DAY, type AnswerReveal, type AnswerSuggestion, type Category, type ServedQuestion, type UnlimitedInfo,
} from "@/lib/shared";
import { requireSubscriber } from "./billing";
import { hasUnlimited } from "./access";
import { countsAsUsed, loadChallenges } from "./challenges";
import { dateKey } from "./daily";
import { syncGenerated } from "./kb/generated";
import { COMPILED, resolveAnswer, suggestAnswer } from "./kb/matcher";
import { normalize } from "./kb/normalize";
import { RESERVE_META, UNLIMITED_META, getQuestion } from "./kb/bank";
import { crowdShare, scoreFixed, type Crowd } from "./scoring";
import { CONFIRM_MS, GameError, ensurePlayer, pendingChoice, pickPending, suggestionOf } from "./service";
import { mutate, read, type UnlimitedState } from "./store";

/**
 * Unlimited mode: endless sets of seven, for subscribers. Unranked by construction: answers are
 * stored in player.unlimited and db.unlimitedAnswers, never in db.plays (the only source for
 * leaderboards, streaks and daily stats).
 */

const DURATION_MS = QUESTION_SECONDS * 1000;
const GRACE_MS = 2500;
/**
 * What Unlimited can serve: every Unlimited-only question, plus daily questions whose day has passed.
 * Daily questions that haven't had their day yet (today's, the days scheduled ahead, and the reserve still
 * waiting to be scheduled) never appear, so practice can't spoil a matchday. Daily questions are never
 * repeated, so once played they retire here for good.
 */
async function unlimitedPool(): Promise<{ id: string; category: Category }[]> {
  const today = dateKey();
  await loadChallenges([today]);
  const playedDays = await read((db) => {
    const ids = new Set<string>();
    // Hand-written questions retire only after their final daily turn (challenges.ts: FINAL_LAP_FROM).
    for (const [d, rec] of Object.entries(db.challenges)) if (d < today) rec.questionIds.filter((id) => countsAsUsed(id, d)).forEach((id) => ids.add(id));
    return ids;
  });
  const retired = [...COMPILED.values(), ...RESERVE_META].filter((q) => playedDays.has(q.id));
  return [...retired.map((q) => ({ id: q.id, category: q.category })), ...UNLIMITED_META.map((q) => ({ id: q.id, category: q.category }))];
}

const questionById = getQuestion;

const fresh = (): UnlimitedState => ({
  current: null, setIndex: 0, setPoints: 0, seen: [], answered: 0, correct: 0, points: 0, sets: 0, bestSet: 0,
});

/** What subscribers have answered to a question in Unlimited (display only; points come from fixed tiers). */
function crowd(counts: Record<string, number> | undefined): Crowd {
  const real = new Map(Object.entries(counts ?? {}));
  return { real, realTotal: [...real.values()].reduce((a, b) => a + b, 0) };
}

export async function unlimitedInfo(playerId: string): Promise<UnlimitedInfo> {
  await ensurePlayer(playerId);
  const pool = await unlimitedPool();
  return read((db) => {
    const p = db.players[playerId];
    const u = p.unlimited ?? fresh();
    return {
      subscribed: hasUnlimited(p),
      signedIn: !!p.account,
      setIndex: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setIndex,
      setPoints: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setPoints,
      setGoals: u.setIndex >= QUESTIONS_PER_DAY ? 0 : u.setGoals ?? 0,
      stats: { answered: u.answered, correct: u.correct, points: u.points, sets: u.sets, bestSet: u.bestSet },
      available: pool.length,
    };
  });
}

export async function unlimitedNext(playerId: string, category: Category | null): Promise<ServedQuestion> {
  await requireSubscriber(playerId);
  const lang = await requestLang();
  const pool = await unlimitedPool();
  return mutate((db) => {
    const p = db.players[playerId];
    const u = (p.unlimited ??= fresh());
    const now = Date.now();

    if (u.current && !u.current.answered) {
      const pending = u.current.pending;
      if (pending && now - pending.at <= CONFIRM_MS) {
        const q = questionById(u.current.qid);
        if (q) return { ...serve(q.id, u.setIndex, u.current.servedAt, now, lang), remainingMs: 0, pending: { index: u.setIndex, submitted: pending.raw, suggestion: pending.display } };
      }
      if (!pending && now - u.current.servedAt <= DURATION_MS + GRACE_MS) {
        const q = questionById(u.current.qid);
        if (q) return serve(q.id, u.setIndex, u.current.servedAt, now, lang);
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

    const candidates = pool.filter((q) => !category || q.category === category);
    if (!candidates.length) throw new GameError(404, "No questions available in that category right now.");
    const q = pickNext(u, candidates);
    // `seen` is a most-recent-last history without duplicates: a replayed question moves to the end.
    u.seen = u.seen.filter((id) => id !== q.id);
    u.seen.push(q.id);
    if (u.seen.length > SEEN_MAX) u.seen.splice(0, u.seen.length - SEEN_MAX);
    u.current = { qid: q.id, servedAt: now, answered: false };
    return serve(q.id, u.setIndex, now, now, lang);
  });
}

const SEEN_MAX = 1000;

/**
 * Next question: one this player has never had, if any. Once they have had them all, the ones they had longest
 * ago come back first (picked at random among the oldest third), and never one from the set in progress.
 */
/** Exported for tests. */
export function pickNext<Q extends { id: string }>(u: UnlimitedState, candidates: Q[]): Q {
  const random = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  const lastSeen = new Map(u.seen.map((id, i) => [id, i]));
  const unseen = candidates.filter((q) => !lastSeen.has(q.id));
  if (unseen.length) return random(unseen);
  const thisSet = new Set(u.setIndex > 0 ? u.seen.slice(-u.setIndex) : []);
  const pool = candidates.filter((q) => !thisSet.has(q.id));
  const oldestFirst = (pool.length ? pool : candidates).sort((a, b) => lastSeen.get(a.id)! - lastSeen.get(b.id)!);
  return random(oldestFirst.slice(0, Math.max(1, Math.ceil(oldestFirst.length / 3))));
}

function serve(qid: string, index: number, servedAt: number, now: number, lang: Lang = "en"): ServedQuestion {
  const q = questionById(qid)!;
  return {
    index, text: localizeQuestion(q.text, lang, q.id), category: q.category, difficulty: q.difficulty,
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

export async function unlimitedAnswer(playerId: string, rawInput: string, confirm?: boolean | number): Promise<AnswerReveal | AnswerSuggestion> {
  await requireSubscriber(playerId);
  await syncGenerated(); // the open question may be a generated one (e.g. after a restart)
  const typed = String(rawInput ?? "").slice(0, 80).trim();
  return mutate((db) => {
    const u = db.players[playerId].unlimited;
    if (!u?.current || u.current.answered) throw new GameError(409, "No open question. Fetch the next one.");
    const q = questionById(u.current.qid);
    if (!q) throw new GameError(409, "That question is no longer available. Fetch the next one.");
    const index = u.setIndex;
    const now = Date.now();
    // Same "Did you mean …?" rules as the daily game (service.ts, submitAnswer).
    const pending = u.current.pending ?? null;
    let raw = typed;
    let late: boolean;
    let match: { key: string; display: string } | null;
    if (pending) {
      if (confirm === undefined && now - pending.at <= CONFIRM_MS) return suggestionOf(index, pending);
      raw = pending.raw;
      late = false;
      match = now - pending.at > CONFIRM_MS ? null : pickPending(pending, confirm);
    } else {
      late = now - u.current.servedAt > DURATION_MS + GRACE_MS;
      const r = !late && raw ? resolveAnswer(q, raw) : null;
      match = r?.kind === "match" ? r.match : null;
      if (r?.kind === "choose") {
        u.current.pending = pendingChoice(index, raw, now, q, r.options);
        return suggestionOf(index, u.current.pending);
      }
      if (!match && !late && raw) {
        const sg = suggestAnswer(q, raw);
        if (sg) {
          u.current.pending = { index, raw, key: sg.key, display: sg.display, at: now };
          return suggestionOf(index, u.current.pending);
        }
      }
    }
    u.current.pending = null;

    const s = match ? scoreFixed(q, match.key, db.tierOverrides) : null;
    if (match) {
      const counts = (db.unlimitedAnswers[q.id] ??= {});
      counts[match.key] = (counts[match.key] ?? 0) + 1;
    } else if (raw && !late) {
      // Wrong answers feed the admin's "Common misses" list (a misspelling to accept, or a new answer).
      const k = normalize(raw);
      if (k) { const m = ((db.unlimitedMisses[q.id] ??= {})[k] ??= { raw: raw.slice(0, 80), n: 0 }); m.n++; }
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
