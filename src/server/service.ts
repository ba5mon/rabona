import "server-only";
import {
  KIT_COLORS, PATTERNS, QUESTION_SECONDS, QUESTIONS_PER_DAY, RARITY_TIERS, encodeAvatar,
  type AnswerReveal, type DailyInfo, type LeaderboardRow, type ProfilePayload, type PublicPlayer,
  type QuestionResult, type RarityId, type ResultsPayload, type ServedQuestion,
} from "@/lib/shared";
import { loadChallenges, questionsFor } from "./challenges";
import { addDays, challengeNumber, dateKey, nextResetIso } from "./daily";
import { matchAnswer } from "./kb/matcher";
import { buildPool, scoreAnswer, SIMULATED_SIZE, topAnswers, type Pool } from "./scoring";
import { isActive } from "./access";
import { mutate, read, touchPlayDays, type PlayerRec, type PlayRec } from "./store";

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
        color: Math.floor(Math.random() * KIT_COLORS.length),
        pattern: PATTERNS[Math.floor(Math.random() * PATTERNS.length)],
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

const pub = (p: PlayerRec): PublicPlayer => ({ id: p.id, name: p.name, avatar: p.avatar, friendCode: p.friendCode, vip: isActive(p.subscription) });

// ---------------- Scoring helpers ----------------

type PoolCache = Map<string, Pool>;

function completedPlays(plays: Record<string, PlayRec> | undefined): PlayRec[] {
  return Object.values(plays ?? {}).filter((p) => p.finishedAt);
}

/** Every real player who has submitted at least one answer counts toward the rarity pool. */
function poolPlays(plays: Record<string, PlayRec> | undefined): PlayRec[] {
  return Object.values(plays ?? {}).filter((p) => p.answers.some(Boolean));
}

function getPool(cache: PoolCache, date: string, i: number, plays: PlayRec[]): Pool {
  const k = `${date}:${i}`;
  let pool = cache.get(k);
  if (!pool) {
    pool = buildPool(date, i, questionsFor(date)[i], plays);
    cache.set(k, pool);
  }
  return pool;
}

function scorePlay(play: PlayRec, allPlays: PlayRec[], cache: PoolCache) {
  return play.answers.map((a, i) => {
    if (!a?.key) return { rarity: null as RarityId | null, points: 0, share: 0, realSame: 0 };
    return scoreAnswer(getPool(cache, play.date, i, allPlays), a.key);
  });
}

function totalFor(play: PlayRec, allPlays: PlayRec[], cache: PoolCache) {
  return scorePlay(play, allPlays, cache).reduce((s, x) => s + x.points, 0);
}

// ---------------- Streaks ----------------

export function completedDates(db: { plays: Record<string, Record<string, PlayRec>> }, playerId: string): string[] {
  return Object.keys(db.plays).filter((d) => db.plays[d][playerId]?.finishedAt).sort();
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

export async function dailyInfo(playerId: string): Promise<DailyInfo> {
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
      streak: streaks(completedDates(db, playerId)).current,
      scoreSoFar: play ? totalFor(play, poolPlays(db.plays[date]), new Map()) : 0,
      goalsSoFar: play ? play.answers.filter((a) => a?.key).length : 0,
    };
  });
}

function timeoutRecord(at: number) {
  return { raw: "", key: null, display: null, at, timedOut: true };
}

/** Serve the current question, starting its server-side clock. Abandoned questions expire. */
export async function nextQuestion(playerId: string): Promise<ServedQuestion | { done: true }> {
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
      if (served && now - served > DURATION_MS + GRACE_MS) {
        play.answers[i] = timeoutRecord(now); // left the page mid-question
        continue;
      }
      if (!served) play.servedAt[i] = now;
      const q = qs[i];
      return {
        index: i, text: q.text, category: q.category, difficulty: q.difficulty,
        remainingMs: Math.max(0, play.servedAt[i]! + DURATION_MS - now), durationMs: DURATION_MS,
      };
    }
    play.finishedAt ??= now;
    return { done: true as const };
  });
}

export async function submitAnswer(playerId: string, index: number, rawInput: string): Promise<AnswerReveal> {
  const date = await activeGameDate(playerId);
  await loadChallenges([date]);
  const qs = questionsFor(date);
  const raw = String(rawInput ?? "").slice(0, 80).trim();
  return mutate((db) => {
    const play = db.plays[date]?.[playerId];
    if (!play) throw new GameError(400, "Kick off first: no active game for today.");
    if (!Number.isInteger(index) || index < 0 || index >= QUESTIONS_PER_DAY) throw new GameError(400, "Bad question index.");
    if (play.answers[index]) throw new GameError(409, "You've already answered this question.");
    const firstOpen = play.answers.findIndex((a) => !a);
    if (index !== firstOpen) throw new GameError(409, "Questions must be answered in order.");
    const served = play.servedAt[index];
    if (!served) throw new GameError(409, "This question hasn't been served yet.");

    const now = Date.now();
    const late = now - served > DURATION_MS + GRACE_MS;
    const match = !late && raw ? matchAnswer(qs[index], raw) : null;
    play.answers[index] = {
      raw, key: match?.key ?? null, display: match?.display ?? null, at: now, timedOut: late || !raw,
    };
    const done = play.answers.every(Boolean);
    if (done) { play.finishedAt = now; BOARD_CACHE.clear(); } // a finished game shows on the tables straight away

    const plays = poolPlays(db.plays[date]);
    const pool = buildPool(date, index, qs[index], plays);
    const s = match ? scoreAnswer(pool, match.key) : null;
    return {
      index, submitted: raw, correct: !!match, timedOut: late || !raw, matched: match?.display ?? null,
      rarity: s?.rarity ?? null, points: s?.points ?? 0, sameRealCount: s?.realSame ?? 0,
      realValidCount: pool.realTotal, simulatedIncluded: pool.simIncluded, share: s?.share ?? 0, done,
    };
  });
}

// ---------------- Results ----------------

export async function results(playerId: string, date: string): Promise<ResultsPayload> {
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

    const cache: PoolCache = new Map();
    const scored = mine ? scorePlay(mine, all, cache) : [];
    const questions: QuestionResult[] = qs.map((q, i) => {
      const pool = getPool(cache, date, i, all);
      const a = mine?.answers[i] ?? null;
      return {
        index: i, text: q.text, category: q.category, difficulty: q.difficulty,
        submitted: a ? a.raw : null, matched: a?.display ?? null, correct: !!a?.key, timedOut: !!a?.timedOut,
        rarity: scored[i]?.rarity ?? null, points: scored[i]?.points ?? 0,
        realValidCount: pool.realTotal, simulatedCount: pool.simTotal,
        topAnswers: topAnswers(pool, q), validAnswerPool: q.answers.length,
      };
    });
    const totals = done.map((p) => ({ id: p.playerId, total: totalFor(p, all, cache) })).sort((a, b) => b.total - a.total);
    const myTotal = scored.reduce((s, x) => s + x.points, 0);
    const rankIdx = totals.findIndex((t) => t.id === playerId);
    const myDates = completedDates(db, playerId);
    const best = myDates.reduce<number | null>((m, d) => {
      const t = totalFor(db.plays[d][playerId], poolPlays(db.plays[d]), cache);
      return m === null || t > m ? t : m;
    }, null);
    const pool0 = getPool(cache, date, 0, all);
    return {
      date, number: challengeNumber(date), isToday, played: !!mine, completed: !!mine?.finishedAt,
      total: myTotal, questions,
      stats: {
        realPlayers: done.length,
        averageScore: totals.length ? Math.round(totals.reduce((s, t) => s + t.total, 0) / totals.length) : null,
        highestScore: totals.length ? totals[0].total : null,
        rank: rankIdx >= 0 ? rankIdx + 1 : null,
        simulatedBaseline: pool0.simIncluded,
        simulatedPerQuestion: pool0.simIncluded ? SIMULATED_SIZE : 0,
      },
      streak: streaks(myDates, today).current,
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

export async function leaderboard(playerId: string, period: Period, friendsOnly: boolean): Promise<{ rows: LeaderboardRow[]; range: string }> {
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
      const cache: PoolCache = new Map();
      for (const d of dates) {
        const all = poolPlays(db.plays[d]);
        for (const p of completedPlays(db.plays[d])) {
          const cur = agg.get(p.playerId) ?? { score: 0, games: 0 };
          cur.score += totalFor(p, all, cache);
          cur.games++;
          agg.set(p.playerId, cur);
        }
      }
      BOARD_CACHE.set(ck, { at: Date.now(), agg });
    }
    const allowed = friendsOnly ? new Set([playerId, ...me.friends]) : null;
    const rows = [...agg.entries()]
      .filter(([id]) => (!allowed || allowed.has(id)) && db.players[id])
      .sort((a, b) => b[1].score - a[1].score || a[1].games - b[1].games)
      .slice(0, 100)
      .map(([id, v], i, arr) => {
        const p = db.players[id];
        const rank = i > 0 && arr[i - 1][1].score === v.score ? -1 : i + 1;
        return {
          rank, playerId: id, name: p.name, avatar: p.avatar, score: v.score, games: v.games,
          streak: streaks(completedDates(db, id), today).current, isYou: id === playerId, vip: isActive(p.subscription),
        };
      });
    // Shared ranks for ties.
    for (let i = 0; i < rows.length; i++) if (rows[i].rank === -1) rows[i].rank = rows[i - 1].rank;
    const range =
      period === "daily" ? today
      : period === "weekly" ? `${dates[0]} → ${today}`
      : period === "monthly" ? new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : "All time";
    return { rows, range };
  });
}

// ---------------- Profile & friends ----------------

export async function profile(playerId: string): Promise<ProfilePayload> {
  const me = await ensurePlayer(playerId);
  const today = dateKey();
  await loadPlayerDates(playerId);
  return read((db) => {
    const dates = completedDates(db, playerId);
    const cache: PoolCache = new Map();
    const rarityCounts = Object.fromEntries([...RARITY_TIERS.map((t) => [t.id, 0]), ["wrong", 0]]) as Record<RarityId | "wrong", number>;
    let correct = 0;
    let answered = 0;
    const history = dates.map((d) => {
      const play = db.plays[d][playerId];
      const s = scorePlay(play, poolPlays(db.plays[d]), cache);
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
    const st = streaks(dates, today);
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
    if (typeof avatar === "string" && /^\d{1,2}-(plain|stripes|hoops|sash|halves)-\d{1,2}$/.test(avatar)) p.avatar = avatar;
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
    for (const p of Object.values(db.players)) if (p.friends.includes(playerId)) p.friends = p.friends.filter((f) => f !== playerId);
    for (const [k, sub] of Object.entries(db.pushSubs)) if (sub.playerId === playerId) delete db.pushSubs[k];
    delete db.players[playerId];
    return { ok: true };
  });
}
