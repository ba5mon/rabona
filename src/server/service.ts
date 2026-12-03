import "server-only";
import { holderBadges, settleAwards, trophiesOf } from "./awards";
import { syncAfterPlay } from "./economy";
import { localizeQuestion, requestLang } from "./question-i18n";
import { kitAllowed } from "./shop";
import { lookFrom } from "@/lib/store-items";
import {
  FREE_COLORS, FREE_PATTERNS, PATTERNS, QUESTION_SECONDS, decodeAvatar, QUESTIONS_PER_DAY, RARITY_TIERS, TIER_BY_ID, encodeAvatar,
  type AnswerReveal, type AnswerSuggestion, type DailyInfo, type LeaderboardRow, type ProfilePayload, type PublicPlayer,
  type QuestionResult, type RarityId, type ResultsPayload, type ServedQuestion,
} from "@/lib/shared";
import { loadChallenges, questionsFor } from "./challenges";
import { addDays, challengeNumber, dateKey, nextResetIso } from "./daily";
import { labelFor, resolveAnswer, suggestAnswer, type CompiledQuestion } from "./kb/matcher";
import { crowdFor, crowdShare, deepCuts, rarestGiven, scoreFixed, topAnswers } from "./scoring";
import { hasUnlimited, isActive } from "./access";
import { clearRequests, requestsFor } from "./friends";
import { applyDataFixes } from "./fixes";
import { mutate, read, touchPlayDays, type PendingSuggestion, type PlayerRec, type PlayRec } from "./store";

const DURATION_MS = QUESTION_SECONDS * 1000;
const GRACE_MS = 2500; // network latency allowance

export class GameError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------------- Players ----------------

function newFriendCode(existing: Set<string>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let c = "";
    for (let i = 0; i < 6; i++) c += alphabet[Math.floor(Math.random() * alphabet.length)];
    if (!existing.has(c)) return c;
  }
}

export async function ensurePlayer(id: string): Promise<PlayerRec> {
  const found = await read((db) => db.players[id]);
  if (found) return found;
  return mutate((db) => {
    if (db.players[id]) return db.players[id];
    const codes = new Set(Object.values(db.players).map((p) => p.friendCode));
    const rec: PlayerRec = {
      id,
      name: `Fan ${id.replace(/-/g, "").slice(0, 4).toUpperCase()}`,
      avatar: encodeAvatar({
        color: Math.floor(Math.random() * FREE_COLORS),
        pattern: PATTERNS[Math.floor(Math.random() * FREE_PATTERNS)],
        number: 1 + Math.floor(Math.random() * 23),
      }),
      friendCode: newFriendCode(codes),
      friends: [],
      createdAt: Date.now(),
    };
    db.players[id] = rec;
    return rec;
  });
}

const pub = (p: PlayerRec): PublicPlayer => ({ id: p.id, name: p.name, avatar: p.avatar, friendCode: p.friendCode, vip: hasUnlimited(p), look: lookFrom(p.equipped) });

// ---------------- Scoring helpers ----------------

export function completedPlays(plays: Record<string, PlayRec> | undefined): PlayRec[] {
  return Object.values(plays ?? {}).filter((p) => p.finishedAt);
}

/** Every real player who has submitted at least one answer counts toward the "what players answered" stats. */
function poolPlays(plays: Record<string, PlayRec> | undefined): PlayRec[] {
  return Object.values(plays ?? {}).filter((p) => p.answers.some(Boolean));
}

/** Points per question: the tier saved with each answer when it was given. */
function scorePlay(play: PlayRec) {
  return play.answers.map((a) => {
    const rarity = a?.key ? a.rarity ?? null : null;
    return { rarity, points: rarity ? TIER_BY_ID[rarity].points : 0 };
  });
}

export function totalFor(play: PlayRec) {
  return scorePlay(play).reduce((s, x) => s + x.points, 0);
}

/**
 * Games played before fixed tiers were scored by the crowd. On the first request after the upgrade, every
 * past answer is rescored with its fixed tier (including admin corrections made by then), so all results,
 * personal bests and leaderboards follow the new tiers. After that, tiers are locked into answers as they
 * are given. Runs once per database (db.scoringVersion).
 */
const SCORING_VERSION = 3;
const RS = globalThis as { __rabonaRescored?: Promise<void> };
export function rescoreWithFixedTiers(): Promise<void> {
  RS.__rabonaRescored ??= (async () => {
    if (await read((db) => db.scoringVersion === SCORING_VERSION)) return;
    await loadChallenges(await read((db) => Object.keys(db.plays)));
    await mutate((db) => {
      if (db.scoringVersion === SCORING_VERSION) return;
      const days = Object.keys(db.plays);
      let answers = 0;
      for (const d of days) {
        const qs = questionsFor(d);
        for (const p of Object.values(db.plays[d])) {
          p.answers.forEach((a, i) => {
            if (!a) return;
            a.rarity = a.key ? scoreFixed(qs[i], a.key, db.tierOverrides).rarity : null;
            answers++;
          });
        }
      }
      touchPlayDays(days);
      db.scoringVersion = SCORING_VERSION;
      console.log(`[rabona] rescored ${answers} answers on ${days.length} days with fixed tiers`);
    });
  })().then(applyDataFixes).catch((e) => {
    RS.__rabonaRescored = undefined; // try again on the next request
    throw e;
  });
  return RS.__rabonaRescored;
}

// ---------------- Streaks ----------------

export function completedDates(db: { plays: Record<string, Record<string, PlayRec>> }, playerId: string): string[] {
  return Object.keys(db.plays).filter((d) => db.plays[d][playerId]?.finishedAt).sort();
}

/** The days that count toward a player's streak: finished daily games plus days an admin credited (PlayerRec.streakCredits). */
export function streakDates(db: { plays: Record<string, Record<string, PlayRec>>; players: Record<string, PlayerRec> }, playerId: string): string[] {
  const done = completedDates(db, playerId);
  const credits = db.players[playerId]?.streakCredits;
  return credits?.length ? [...new Set([...done, ...credits])].sort() : done;
}

export function streaks(dates: string[], today = dateKey()) {
  const set = new Set(dates);
  let current = 0;
  let cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest };
}

// ---------------- Daily / gameplay ----------------

/** A game that was in progress at the 00:00 UTC reset may be finished, on its own questions, for this long. */
const FINISH_AFTER_RESET_MS = 10 * 60_000;

/**
 * Which day's challenge this player is playing. Normally today; but a game started before the
 * reset stays on the day it started, so a player never switches question sets mid-game.
 */
async function activeGameDate(playerId: string): Promise<string> {
  const today = dateKey();
  const yesterday = addDays(today, -1);
  const sinceReset = Date.now() - Date.parse(`${today}T00:00:00Z`);
  return read((db) => {
    if (db.plays[today]?.[playerId]) return today;
    const prev = db.plays[yesterday]?.[playerId];
    return prev && !prev.finishedAt && sinceReset < FINISH_AFTER_RESET_MS ? yesterday : today;
  });
}

/** Load the challenges for every date this player has completed (for personal bests and history). */
async function loadPlayerDates(playerId: string) {
  await loadChallenges(await read((db) => completedDates(db, playerId)));
}

/**
 * Everyone who has ever answered a daily question (a deleted account's games stay as one anonymous player).
 * Counted over every day of games, so it's cached for a minute.
 */
const ALL_TIME = globalThis as { __rabonaAllTime?: { at: number; n: number } };
function allTimePlayers(plays: Record<string, Record<string, PlayRec>>): number {
  const hit = ALL_TIME.__rabonaAllTime;
  if (hit && Date.now() - hit.at < 60_000) return hit.n;
  const ids = new Set<string>();
  for (const day of Object.values(plays)) for (const [id, p] of Object.entries(day)) if (p.answers.some(Boolean)) ids.add(id);
  ALL_TIME.__rabonaAllTime = { at: Date.now(), n: ids.size };
  return ids.size;
}

export async function dailyInfo(playerId: string): Promise<DailyInfo> {
  await rescoreWithFixedTiers();
  const player = await ensurePlayer(playerId);
  const date = await activeGameDate(playerId);
  await loadChallenges([date]);
  return read((db) => {
    const play = db.plays[date]?.[playerId];
    const answered = play?.answers.filter(Boolean).length ?? 0;
    return {
      date,
      number: challengeNumber(date),
      resetAt: nextResetIso(),
      status: !play ? "not_started" : play.finishedAt ? "completed" : "in_progress",
      answeredCount: answered,
      categories: questionsFor(date).map((q) => q.category),
      realPlayersToday: poolPlays(db.plays[date]).length,
      player: pub(player),
      streak: streaks(streakDates(db, playerId)).current,
      scoreSoFar: play ? totalFor(play) : 0,
      goalsSoFar: play ? play.answers.filter((a) => a?.key).length : 0,
      friendRequests: Object.keys(db.players[playerId]?.friendRequestsIn ?? {}).length,
      totalPlayers: allTimePlayers(db.plays),
    };
  });
}

function timeoutRecord(at: number) {
  return { raw: "", key: null, display: null, at, timedOut: true };
}

/** Serve the current question, starting its server-side clock. Abandoned questions expire. */
export async function nextQuestion(playerId: string): Promise<ServedQuestion | { done: true }> {
  const lang = await requestLang();
  await ensurePlayer(playerId);
  const date = await activeGameDate(playerId);
  await loadChallenges([date]);
  const qs = questionsFor(date);
  return mutate((db) => {
    db.plays[date] ??= {};
    let play = db.plays[date][playerId];
    if (!play) {
      play = {
        playerId, date, startedAt: Date.now(), finishedAt: null,
        servedAt: Array(QUESTIONS_PER_DAY).fill(null), answers: Array(QUESTIONS_PER_DAY).fill(null),
      };
      db.plays[date][playerId] = play;
    }
    const now = Date.now();
    for (let i = 0; i < QUESTIONS_PER_DAY; i++) {
      if (play.answers[i]) continue;
      const served = play.servedAt[i];
      const pending = play.pending?.index === i ? play.pending : null;
      if (pending && now - pending.at > CONFIRM_MS) {
        // A "Did you mean …?" left unanswered counts as a no: what was typed stands, and it's wrong.
        play.answers[i] = { raw: pending.raw, key: null, display: null, at: pending.at, timedOut: false, rarity: null };
        play.pending = null;
        continue;
      }
      if (pending) {
        const q = qs[i];
        return {
          index: i, text: localizeQuestion(q.text, lang, q.id), category: q.category, difficulty: q.difficulty, remainingMs: 0, durationMs: DURATION_MS,
          pending: suggestionOf(i, pending),
        };
      }
      if (served && now - served > DURATION_MS + GRACE_MS) {
        play.answers[i] = timeoutRecord(now); // left the page mid-question
        continue;
      }
      if (!served) play.servedAt[i] = now;
      const q = qs[i];
      return {
        index: i, text: localizeQuestion(q.text, lang, q.id), category: q.category, difficulty: q.difficulty,
        remainingMs: Math.max(0, play.servedAt[i]! + DURATION_MS - now), durationMs: DURATION_MS,
      };
    }
    play.finishedAt ??= now;
    return { done: true as const };
  });
}

/** What the player is asked: "Did you mean X?" (one answer) or "Which one?" (several, e.g. the two Ronaldos). */
export function suggestionOf(index: number, p: PendingSuggestion) {
  return p.options && p.options.length > 1
    ? { index, submitted: p.raw, suggestion: p.options[0].label, options: p.options.map((o) => o.label) }
    : { index, submitted: p.raw, suggestion: p.options?.[0]?.label ?? p.display };
}
/** A pending question for a name that has to be confirmed or picked ("Ronaldo"). */
export function pendingChoice(index: number, raw: string, at: number, q: CompiledQuestion, options: { answerIndex: number; key: string; display: string }[]): PendingSuggestion {
  const opts = options.map((o) => ({ key: o.key, display: o.display, label: labelFor(q, o.answerIndex) }));
  return { index, raw, key: opts[0].key, display: opts[0].display, at, options: opts };
}
/** The answer the player confirmed: true = the single suggestion, a number = that choice, false/other = none. */
export function pickPending(p: PendingSuggestion, confirm: boolean | number | undefined): { key: string; display: string } | null {
  if (typeof confirm === "number") { const o = p.options?.[confirm]; return o ? { key: o.key, display: o.display } : null; }
  return confirm === true ? { key: p.key, display: p.display } : null;
}

/** How long a player has to answer a "Did you mean …?" before it counts as a no. */
export const CONFIRM_MS = 60_000;

/**
 * `confirm` answers a pending "Did you mean …?": true takes the suggested answer, false keeps what was typed
 * (and it's wrong). Without it, a close spelling returns the suggestion instead of a result. Once a suggestion
 * is shown the answer is locked in: a new submission only brings the same question back, so suggestions can't
 * be used to fish for accepted answers.
 */
export async function submitAnswer(playerId: string, index: number, rawInput: string, confirm?: boolean | number): Promise<AnswerReveal | AnswerSuggestion> {
  await rescoreWithFixedTiers();
  const date = await activeGameDate(playerId);
  await loadChallenges([date]);
  const qs = questionsFor(date);
  const typed = String(rawInput ?? "").slice(0, 80).trim();
  const out = await mutate((db): AnswerReveal | AnswerSuggestion => {
    const play = db.plays[date]?.[playerId];
    if (!play) throw new GameError(400, "Kick off first: no active game for today.");
    if (!Number.isInteger(index) || index < 0 || index >= QUESTIONS_PER_DAY) throw new GameError(400, "Bad question index.");
    if (play.answers[index]) throw new GameError(409, "You've already answered this question.");
    const firstOpen = play.answers.findIndex((a) => !a);
    if (index !== firstOpen) throw new GameError(409, "Questions must be answered in order.");
    const served = play.servedAt[index];
    if (!served) throw new GameError(409, "This question hasn't been served yet.");

    const now = Date.now();
    const pending = play.pending?.index === index ? play.pending : null;
    let raw = typed;
    let at = now;
    let match: { key: string; display: string } | null;
    let late: boolean;
    if (pending) {
      if (confirm === undefined && now - pending.at <= CONFIRM_MS) return suggestionOf(index, pending);
      raw = pending.raw;
      at = pending.at; // the shot was taken when it was typed: thinking about the suggestion costs no time
      late = false;
      match = now - pending.at > CONFIRM_MS ? null : pickPending(pending, confirm);
    } else {
      late = now - served > DURATION_MS + GRACE_MS;
      const r = !late && raw ? resolveAnswer(qs[index], raw) : null;
      match = r?.kind === "match" ? r.match : null;
      if (r?.kind === "choose") {
        play.pending = pendingChoice(index, raw, now, qs[index], r.options);
        return suggestionOf(index, play.pending);
      }
      if (!match && !late && raw) {
        const s = suggestAnswer(qs[index], raw);
        if (s) {
          play.pending = { index, raw, key: s.key, display: s.display, at: now };
          return suggestionOf(index, play.pending);
        }
      }
    }
    play.pending = null;
    play.answers[index] = {
      raw, key: match?.key ?? null, display: match?.display ?? null, at, timedOut: late || !raw,
    };
    const done = play.answers.every(Boolean);
    if (done) { play.finishedAt = now; BOARD_CACHE.clear(); } // a finished game shows on the tables straight away

    const s = match ? scoreFixed(qs[index], match.key, db.tierOverrides) : null;
    play.answers[index]!.rarity = s?.rarity ?? null;
    const crowd = crowdFor(index, poolPlays(db.plays[date]));
    const c = match ? crowdShare(crowd, match.key) : null;
    return {
      index, submitted: raw, correct: !!match, timedOut: late || !raw, matched: match?.display ?? null,
      rarity: s?.rarity ?? null, points: s?.points ?? 0, sameRealCount: c?.realSame ?? 0,
      realValidCount: crowd.realTotal, share: c?.share ?? 0, done,
    };
  });
  // a finished game pays its achievements and daily tasks straight away
  if ("done" in out && out.done) await syncAfterPlay(playerId).catch((e) => console.error("[rabona] coins after a game:", e));
  return out;
}

// ---------------- Results ----------------

export async function results(playerId: string, date: string): Promise<ResultsPayload> {
  const lang = await requestLang();
  await rescoreWithFixedTiers();
  const player = await ensurePlayer(playerId);
  const today = dateKey();
  if (date > today) throw new GameError(404, "That challenge hasn't kicked off yet.");
  await loadChallenges([date]);
  await loadPlayerDates(playerId);
  const qs = questionsFor(date);
  return read((db) => {
    const playsMap = db.plays[date];
    const all = poolPlays(playsMap);
    const done = completedPlays(playsMap);
    const mine = playsMap?.[playerId];
    const isToday = date === today;
    // Today's questions and answers stay hidden until you've finished.
    if (isToday && !mine?.finishedAt) throw new GameError(403, "Finish today's challenge to see the results.");

    const scored = mine ? scorePlay(mine) : [];
    const questions: QuestionResult[] = qs.map((q, i) => {
      const crowd = crowdFor(i, all);
      const a = mine?.answers[i] ?? null;
      return {
        index: i, text: localizeQuestion(q.text, lang, q.id), category: q.category, difficulty: q.difficulty,
        submitted: a ? a.raw : null, matched: a?.display ?? null, correct: !!a?.key, timedOut: !!a?.timedOut,
        rarity: scored[i]?.rarity ?? null, points: scored[i]?.points ?? 0,
        realValidCount: crowd.realTotal,
        topAnswers: topAnswers(crowd, q, db.tierOverrides), validAnswerPool: q.answers.length,
        rarestGiven: rarestGiven(crowd, q, db.tierOverrides),
        // Today's deep cuts stay hidden until the reset, so they can't be passed to players still playing.
        deepCuts: isToday ? null : deepCuts(crowd, q, db.tierOverrides),
      };
    });
    const totals = done.map((p) => ({ id: p.playerId, total: totalFor(p) })).sort((a, b) => b.total - a.total);
    const myTotal = scored.reduce((s, x) => s + x.points, 0);
    const rankIdx = totals.findIndex((t) => t.id === playerId);
    const myDates = completedDates(db, playerId);
    const best = myDates.reduce<number | null>((m, d) => {
      const t = totalFor(db.plays[d][playerId]);
      return m === null || t > m ? t : m;
    }, null);
    return {
      date, number: challengeNumber(date), isToday, played: !!mine, completed: !!mine?.finishedAt,
      total: myTotal, questions,
      stats: {
        realPlayers: done.length,
        averageScore: totals.length ? Math.round(totals.reduce((s, t) => s + t.total, 0) / totals.length) : null,
        highestScore: totals.length ? totals[0].total : null,
        rank: rankIdx >= 0 ? rankIdx + 1 : null,
      },
      // streakDates, not myDates: days credited at /admin/streaks count here too, as on the profile and leaderboard
      streak: streaks(streakDates(db, playerId), today).current,
      personalBest: best,
      player: pub(player),
    };
  });
}

// ---------------- Leaderboards ----------------

export type Period = "daily" | "weekly" | "monthly" | "alltime";

/** The calendar month so far (UTC): the 1st through today. */
function monthDates(today: string): string[] {
  const day = Number(today.slice(8, 10));
  return Array.from({ length: day }, (_, i) => addDays(today, -(day - 1) + i));
}

function weekDates(today: string): string[] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return Array.from({ length: dow + 1 }, (_, i) => addDays(today, -dow + i));
}

const BOARD_TTL_MS = 30_000;
// On globalThis so every copy of this module (one per route bundle) shares it, and finishing a game clears it.
const BOARD_CACHE = ((globalThis as { __rabonaBoards?: Map<string, { at: number; agg: Map<string, { score: number; games: number }> }> }).__rabonaBoards ??= new Map());

/** Only this many rows are sent; a player further down still gets their own position (`you`). */
const BOARD_ROWS = 100;

export async function leaderboard(
  playerId: string, period: Period, friendsOnly: boolean,
): Promise<{ rows: LeaderboardRow[]; range: string; you: LeaderboardRow | null; totalPlayers: number }> {
  await rescoreWithFixedTiers();
  await settleAwards();
  const me = await ensurePlayer(playerId);
  const today = dateKey();
  await loadChallenges(await read((db) => Object.keys(db.plays)));
  return read((db) => {
    const dates =
      period === "daily" ? [today]
      : period === "weekly" ? weekDates(today)
      : period === "monthly" ? monthDates(today)
      : Object.keys(db.plays).sort();
    // The totals are the same for everyone, so they're computed at most every 30 s per table.
    const ck = `${period}:${today}`, hit = BOARD_CACHE.get(ck);
    let agg = hit && Date.now() - hit.at < BOARD_TTL_MS ? hit.agg : null;
    if (!agg) {
      agg = new Map<string, { score: number; games: number }>();
      for (const d of dates) {
        for (const p of completedPlays(db.plays[d])) {
          const cur = agg.get(p.playerId) ?? { score: 0, games: 0 };
          cur.score += totalFor(p);
          cur.games++;
          agg.set(p.playerId, cur);
        }
      }
      BOARD_CACHE.set(ck, { at: Date.now(), agg });
    }
    const allowed = friendsOnly ? new Set([playerId, ...me.friends]) : null;
    const ranked = [...agg.entries()]
      .filter(([id]) => (!allowed || allowed.has(id)) && db.players[id])
      .sort((a, b) => b[1].score - a[1].score || a[1].games - b[1].games);
    // Shared ranks for ties: a player's rank is one more than the number of players strictly ahead.
    const ranks: number[] = [];
    ranked.forEach(([, v], i) => { ranks[i] = i > 0 && ranked[i - 1][1].score === v.score ? ranks[i - 1] : i + 1; });
    const badges = holderBadges(db);
    const row = (i: number): LeaderboardRow => {
      const [id, v] = ranked[i];
      const p = db.players[id];
      return {
        rank: ranks[i], playerId: id, name: p.name, avatar: p.avatar, score: v.score, games: v.games,
        streak: streaks(streakDates(db, id), today).current, isYou: id === playerId, vip: hasUnlimited(p),
        holds: badges.get(id) ?? [], look: lookFrom(p.equipped),
      };
    };
    const rows = ranked.slice(0, BOARD_ROWS).map((_, i) => row(i));
    const mine = ranked.findIndex(([id]) => id === playerId);
    const range =
      period === "daily" ? today
      : period === "weekly" ? `${dates[0]} → ${today}`
      : period === "monthly" ? new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : "All time";
    return { rows, range, you: mine >= 0 ? row(mine) : null, totalPlayers: ranked.length };
  });
}

// ---------------- Profile & friends ----------------

export async function profile(playerId: string): Promise<ProfilePayload> {
  await rescoreWithFixedTiers();
  await settleAwards();
  const me = await ensurePlayer(playerId);
  const today = dateKey();
  await loadPlayerDates(playerId);
  return read((db) => {
    const dates = completedDates(db, playerId);
    const rarityCounts = Object.fromEntries([...RARITY_TIERS.map((t) => [t.id, 0]), ["wrong", 0]]) as Record<RarityId | "wrong", number>;
    let correct = 0;
    let answered = 0;
    const history = dates.map((d) => {
      const play = db.plays[d][playerId];
      const s = scorePlay(play);
      s.forEach((x) => {
        answered++;
        if (x.rarity) {
          correct++;
          rarityCounts[x.rarity]++;
        } else rarityCounts.wrong++;
      });
      return { date: d, number: challengeNumber(d), score: s.reduce((t, x) => t + x.points, 0) };
    });
    const best = history.reduce<{ score: number; date: string } | null>((m, h) => (!m || h.score > m.score ? h : m), null);
    const total = history.reduce((t, h) => t + h.score, 0);
    const st = streaks(streakDates(db, playerId), today);
    return {
      player: pub(me),
      stats: {
        gamesPlayed: history.length, totalPoints: total,
        averageScore: history.length ? Math.round(total / history.length) : null,
        bestScore: best?.score ?? null, bestDate: best?.date ?? null,
        currentStreak: st.current, longestStreak: st.longest,
        correctRate: answered ? correct / answered : null, rarityCounts,
      },
      history: history.reverse().slice(0, 60),
      friends: me.friends.map((id) => db.players[id]).filter(Boolean).map(pub),
      friendRequests: requestsFor(db, me),
      trophies: trophiesOf(db, playerId).map(({ kind, key, points, from, to }) => ({ kind, key, points, from, to })),
      holds: holderBadges(db).get(playerId) ?? [],
      unlimited: me.unlimited
        ? { answered: me.unlimited.answered, correct: me.unlimited.correct, points: me.unlimited.points, sets: me.unlimited.sets, bestSet: me.unlimited.bestSet }
        : null,
    };
  });
}

const NAME_RE = /^[\p{L}\p{N} _.\-']{2,20}$/u;

/** First visit: still on the automatic "Fan 9AA8" name and never picked one, so the site asks once. */
export function needsName(p: PlayerRec | undefined): boolean {
  return !p || (!p.nameChosen && /^Fan [0-9A-F]{4}$/.test(p.name));
}

export async function updateProfile(playerId: string, name: unknown, avatar: unknown) {
  await ensurePlayer(playerId);
  return mutate((db) => {
    const p = db.players[playerId];
    if (typeof name === "string") {
      const n = name.trim().replace(/\s+/g, " ");
      if (!NAME_RE.test(n)) throw new GameError(400, "Usernames are 2–20 letters, numbers, spaces, dots, dashes or underscores.");
      p.name = n;
      p.nameChosen = true;
    }
    if (typeof avatar === "string" && /^\d{1,2}-[a-z]+-\d{1,2}$/.test(avatar) && avatar === encodeAvatar(decodeAvatar(avatar)) && avatar !== p.avatar) {
      if (!kitAllowed(p, avatar)) throw new GameError(403, "That kit design is in the store: buy it first.");
      p.avatar = avatar; p.kitChanged = true;
    }
    return pub(p);
  });
}

export async function addFriend(playerId: string, code: unknown) {
  await ensurePlayer(playerId);
  const c = String(code ?? "").trim().toUpperCase();
  return mutate((db) => {
    const friend = Object.values(db.players).find((p) => p.friendCode === c);
    if (!friend) throw new GameError(404, "No player with that friend code.");
    if (friend.id === playerId) throw new GameError(400, "That's your own code!");
    const me = db.players[playerId];
    if (!me.friends.includes(friend.id)) me.friends.push(friend.id);
    if (!friend.friends.includes(playerId)) friend.friends.push(playerId); // mutual
    clearRequests(me, friend); // a code settles any pending request between them
    return pub(friend);
  });
}

export async function removeFriend(playerId: string, friendId: unknown) {
  return mutate((db) => {
    const me = db.players[playerId];
    if (me) me.friends = me.friends.filter((f) => f !== friendId);
    return { ok: true };
  });
}

// ---------------- Deleting a player ----------------

/**
 * Deletes a player at their request: the profile, name, avatar, Google link, friends, stats and Unlimited
 * progress. Their past daily answers stay only as anonymous answers (moved to a random id with no player),
 * so other players' rarity scores don't shift and nothing points back to them. Billing records mirrored
 * from Paddle are kept, as tax law requires. An Unlimited subscription that still renews must be
 * cancelled first, so nobody keeps paying for a deleted account.
 */
export async function deleteAccount(playerId: string, confirm: unknown) {
  if (confirm !== "DELETE") throw new GameError(400, "Type DELETE to confirm.");
  return mutate((db) => {
    const me = db.players[playerId];
    if (!me) return { ok: true };
    const sub = me.subscription;
    if (sub && !sub.test && isActive(sub) && !sub.cancelAtPeriodEnd) {
      throw new GameError(409, "Cancel your Unlimited subscription first (Manage billing), then delete your account.");
    }
    const anon = crypto.randomUUID();
    touchPlayDays(Object.keys(db.plays).filter((d) => db.plays[d][playerId])); // past days change too
    for (const day of Object.values(db.plays)) {
      const play = day[playerId];
      if (!play) continue;
      delete day[playerId];
      day[anon] = { ...play, playerId: anon };
    }
    for (const [key, id] of Object.entries(db.accounts)) if (id === playerId) delete db.accounts[key];
    for (const p of Object.values(db.players)) {
      if (p.friends.includes(playerId)) p.friends = p.friends.filter((f) => f !== playerId);
      delete p.friendRequestsIn?.[playerId];
      delete p.friendRequestsOut?.[playerId];
    }
    for (const [k, sub] of Object.entries(db.pushSubs)) if (sub.playerId === playerId) delete db.pushSubs[k];
    const arcadeDays = Object.keys(db.arcade).filter((d) => db.arcade[d][playerId]); // Keepy-Uppy scores go too
    for (const d of arcadeDays) delete db.arcade[d][playerId];
    touchPlayDays(arcadeDays);
    const golazoDays = Object.keys(db.golazo).filter((d) => db.golazo[d][playerId]); // DAILY GOLAZO runs too
    for (const d of golazoDays) delete db.golazo[d][playerId];
    touchPlayDays(golazoDays);
    delete db.players[playerId];
    return { ok: true };
  });
}
