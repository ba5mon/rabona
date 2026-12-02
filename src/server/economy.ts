import "server-only";
import { ACHIEVEMENTS, AWARD_COINS, DAILY_RANK_COINS, DAILY_TASKS, KEEPY_RANK_COINS, type EconomyPayload, type Metric } from "@/lib/economy";
import { arcadeOpen, SCORES_FROM } from "./arcade";
import { settleAwards } from "./awards";
import { addDays, dateKey } from "./daily";
import { completedDates, completedPlays, ensurePlayer, streakDates, streaks, totalFor } from "./service";
import { mutate, read, type PlayerRec } from "./store";

/**
 * Coins: earned from achievements, daily tasks, where a day finished on the daily and Keepy-Uppy tables (top 50),
 * and trophies; spent in the store (store-items). Every credit goes through `credit`, which keeps the balance and a
 * short log on the player. Payouts for a finished day or an award are recorded in db.payouts, so each is paid once.
 */

type Db = Parameters<Parameters<typeof read>[0]>[0];

/** Daily tables and Keepy-Uppy days from this one on pay coins (the economy started then). */
const PAYOUTS_FROM = "2026-11-09";
const LOG_MAX = 30;

function credit(p: PlayerRec, amount: number, reason: string, at = Date.now()) {
  if (!amount) return;
  p.coins = (p.coins ?? 0) + amount;
  (p.coinLog ??= []).unshift({ at, amount, reason });
  if (p.coinLog.length > LOG_MAX) p.coinLog.length = LOG_MAX;
}

/** Spend coins (the store). Returns false, changing nothing, if the player can't afford it. */
export function debit(p: PlayerRec, amount: number, reason: string): boolean {
  if ((p.coins ?? 0) < amount) return false;
  credit(p, -amount, reason);
  return true;
}

const RARE_OR_BETTER = new Set(["rare", "very_rare", "legendary", "one_in_a_million"]);
const LEGENDARY_OR_BETTER = new Set(["legendary", "one_in_a_million"]);

/** Everything the achievements are measured on, for one player. */
function metrics(db: Db, p: PlayerRec): Record<Metric, number> {
  const dates = completedDates(db, p.id);
  let bestScore = 0, perfect = 0, rare = 0, legendary = 0, million = 0;
  for (const d of dates) {
    const play = db.plays[d][p.id];
    bestScore = Math.max(bestScore, totalFor(play));
    if (play.answers.length && play.answers.every((a) => a?.key && a.rarity)) perfect++;
    for (const a of play.answers) {
      const r = a?.key ? a.rarity ?? null : null;
      if (!r) continue;
      if (RARE_OR_BETTER.has(r)) rare++;
      if (LEGENDARY_OR_BETTER.has(r)) legendary++;
      if (r === "one_in_a_million") million++;
    }
  }
  let keepyBest = 0;
  for (const day of Object.values(db.arcade)) { const r = day[p.id]; if (r && r.at >= SCORES_FROM) keepyBest = Math.max(keepyBest, r.best); }
  const won = (k: "week" | "month" | "year") => Object.values(db.awards[k]).filter((a) => a.playerId === p.id).length;
  return {
    games: dates.length, longestStreak: streaks(streakDates(db, p.id)).longest, bestScore, perfectGames: perfect,
    rareAnswers: rare, legendaryAnswers: legendary, millionAnswers: million,
    unlimitedCorrect: p.unlimited?.correct ?? 0, keepyBest, friends: p.friends.length,
    bestDailyRank: p.bestDailyRank ?? 0, weekTrophies: won("week"), monthTrophies: won("month"), yearTrophies: won("year"),
    itemsOwned: p.inventory?.length ?? 0, kitChanged: p.kitChanged ? 1 : 0,
  };
}

const reached = (value: number, goal: number, lowerIsBetter?: boolean) => (lowerIsBetter ? value > 0 && value <= goal : value >= goal);

/** Unlock what's been reached and tick off today's tasks, paying their coins. Runs inside a mutate. */
function syncInPlace(db: Db, p: PlayerRec, today: string) {
  const m = metrics(db, p);
  const open = arcadeOpen();
  p.achievements ??= {};
  for (const a of ACHIEVEMENTS) {
    if (p.achievements[a.id] || (a.arcade && !open)) continue;
    if (reached(m[a.metric], a.goal, a.lowerIsBetter)) { p.achievements[a.id] = Date.now(); credit(p, a.coins, `Achievement: ${a.name}`); }
  }
  p.tasks ??= {};
  const play = db.plays[today]?.[p.id];
  const done: Record<string, boolean> = {
    play: !!play?.finishedAt,
    score150: !!play?.finishedAt && totalFor(play) >= 150,
    rare: !!play?.answers.some((a) => a?.key && a.rarity && RARE_OR_BETTER.has(a.rarity)),
    keepy: open && (db.arcade[today]?.[p.id]?.runs ?? 0) > 0,
  };
  for (const t of DAILY_TASKS) {
    if (p.tasks[t.id] === today || !done[t.id]) continue;
    p.tasks[t.id] = today;
    credit(p, t.coins, `Daily task: ${t.name}`);
  }
  return m;
}

/** Shared ranks (ties share a place): sorted [id, score] → id → rank. */
function ranksOf(list: [string, number][]): Map<string, number> {
  const out = new Map<string, number>();
  list.forEach(([id, v], i) => out.set(id, i > 0 && list[i - 1][1] === v ? out.get(list[i - 1][0])! : i + 1));
  return out;
}

const SETTLE = globalThis as { __rabonaPayoutsAt?: number; __rabonaPayoutsRun?: Promise<void> };

/**
 * Pay the finished days' tables and newly decided trophies (once each, recorded in db.payouts). Cheap to call
 * often: runs at most once a minute.
 */
export function settlePayouts(): Promise<void> {
  if (SETTLE.__rabonaPayoutsRun) return SETTLE.__rabonaPayoutsRun;
  if (Date.now() - (SETTLE.__rabonaPayoutsAt ?? 0) < 60_000) return Promise.resolve();
  SETTLE.__rabonaPayoutsAt = Date.now();
  SETTLE.__rabonaPayoutsRun = (async () => {
    await settleAwards();
    const today = dateKey(), keepyOpen = arcadeOpen();
    await mutate((db) => {
      for (let d = PAYOUTS_FROM; d < today; d = addDays(d, 1)) {
        if (!db.payouts[`daily:${d}`]) {
          const list = completedPlays(db.plays[d]).filter((p) => db.players[p.playerId])
            .map((p) => [p.playerId, totalFor(p)] as [string, number]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
          for (const [id, rank] of ranksOf(list)) {
            const p = db.players[id];
            if (!p.bestDailyRank || rank < p.bestDailyRank) p.bestDailyRank = rank;
            credit(p, DAILY_RANK_COINS(rank), `Finished ${d} #${rank} on the daily table`);
          }
          db.payouts[`daily:${d}`] = Date.now();
        }
        if (keepyOpen && !db.payouts[`keepy:${d}`]) {
          const list = Object.entries(db.arcade[d] ?? {}).filter(([id, r]) => r.best > 0 && r.at >= SCORES_FROM && db.players[id])
            .map(([id, r]) => [id, r.best] as [string, number]).sort((a, b) => b[1] - a[1]);
          for (const [id, rank] of ranksOf(list)) {
            const p = db.players[id];
            if (!p.bestKeepyRank || rank < p.bestKeepyRank) p.bestKeepyRank = rank;
            credit(p, KEEPY_RANK_COINS(rank), `Finished ${d} #${rank} in Keepy-Uppy`);
          }
          db.payouts[`keepy:${d}`] = Date.now();
        }
      }
      for (const kind of ["week", "month", "year"] as const) {
        for (const a of Object.values(db.awards[kind])) {
          const key = `award:${kind}:${a.key}`;
          if (db.payouts[key]) continue;
          const p = db.players[a.playerId];
          if (p) credit(p, AWARD_COINS[kind], `Player of the ${kind === "week" ? "Week" : kind === "month" ? "Month" : "Year"} (${a.key})`);
          db.payouts[key] = Date.now();
        }
      }
    });
  })().finally(() => { SETTLE.__rabonaPayoutsRun = undefined; });
  return SETTLE.__rabonaPayoutsRun;
}

/** A player's coins, achievements (with progress) and today's tasks, after crediting anything newly reached. */
export async function economy(playerId: string): Promise<EconomyPayload> {
  await ensurePlayer(playerId);
  await settlePayouts();
  const today = dateKey(), open = arcadeOpen();
  return mutate((db) => {
    const p = db.players[playerId];
    const m = syncInPlace(db, p, today);
    return {
      coins: p.coins ?? 0,
      log: (p.coinLog ?? []).slice(0, 15),
      achievements: ACHIEVEMENTS.filter((a) => !a.arcade || open).map((a) => ({
        id: a.id,
        progress: a.lowerIsBetter ? (m[a.metric] > 0 && m[a.metric] <= a.goal ? a.goal : 0) : Math.min(m[a.metric], a.goal),
        goal: a.goal,
        unlockedAt: p.achievements?.[a.id] ?? null,
      })),
      tasks: DAILY_TASKS.filter((t) => !t.arcade || open).map((t) => ({ id: t.id, done: p.tasks?.[t.id] === today })),
      arcadeOpen: open,
    };
  });
}

/** Called after a daily game or a Keepy-Uppy run finishes, so its achievements and tasks pay out straight away. */
export async function syncAfterPlay(playerId: string): Promise<void> {
  const today = dateKey();
  await mutate((db) => { const p = db.players[playerId]; if (p) syncInPlace(db, p, today); });
}
