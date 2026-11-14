import "server-only";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import postgres from "postgres";
import type { RarityId } from "@/lib/shared";

/**
 * Persistence for the prototype: a single JSON document, in a file or in one Postgres row.
 * The Store interface mirrors supabase/schema.sql so it can be swapped for a Supabase adapter.
 */

export interface PlayerRec {
  id: string;
  name: string;
  avatar: string;
  friendCode: string;
  friends: string[];
  /** Friend requests from name search: player id → when it was sent. Codes add instantly and skip these. */
  friendRequestsIn?: Record<string, number>;
  friendRequestsOut?: Record<string, number>;
  createdAt: number;
  account?: { key: string; provider: string; email: string | null; name: string | null; image: string | null; linkedAt: number };
  nameChosen?: boolean; // set once the player picks or confirms a name (ends the first-visit name prompt)
  subscription?: Subscription;
  /** Founder's Pass: lifetime Unlimited bought with one payment (Paddle transaction), or a local test one. */
  lifetime?: { transactionId: string | null; purchasedAt: number; test: boolean };
  /** The partner whose link brought this player (src/lib/partners.ts), and when. Set once, on the first visit with it. */
  ref?: { id: string; at: number };
  /** Unlimited granted by a voucher code (no billing): active until `until`. Separate from the Paddle subscription. */
  voucher?: { code: string; until: number; redeemedAt: number };
  unlimited?: UnlimitedState;
  /** Coins (earned only, spent in the store) and the last few movements. */
  coins?: number;
  coinLog?: { at: number; amount: number; reason: string }[];
  /** Achievements unlocked: id → when. Daily tasks done: id → the UTC day it was done. */
  achievements?: Record<string, number>;
  tasks?: Record<string, string>;
  /** Best finishes on the daily table and the Keepy-Uppy table (1 = first), set when days are settled. */
  bestDailyRank?: number;
  bestKeepyRank?: number;
  /** Set once the player changes their kit (the "Kit man" achievement). */
  kitChanged?: boolean;
  /** Store: items owned and what's worn in each slot (src/lib/store-items.ts). */
  inventory?: string[];
  equipped?: Record<string, string>;
}

export interface Subscription {
  status: string; // Paddle status: active, trialing, past_due, paused, canceled
  currentPeriodEnd: number; // ms
  cancelAtPeriodEnd: boolean;
  customerId: string | null;
  subscriptionId: string | null;
  test: boolean; // local no-charge test subscription
  paymentFailedAt?: number | null; // last failed renewal, cleared when an invoice is paid
  plan?: "monthly" | "yearly"; // which RABONA Unlimited plan
}

/** Unlimited mode lives entirely outside `plays`, so it can never reach the leaderboards. */
export interface UnlimitedState {
  current: { qid: string; servedAt: number; answered: boolean; pending?: PendingSuggestion | null } | null;
  setIndex: number; // 0..6 within the current set of seven
  setPoints: number;
  setGoals?: number;
  seen: string[];
  answered: number;
  correct: number;
  points: number;
  sets: number;
  bestSet: number;
}

export interface ReportRec {
  id: string;
  playerId: string;
  playerName: string;
  date: string; // the daily game
  index: number | null; // question number (0-based), null when the player couldn't pick one
  questionId: string | null;
  questionText: string;
  submitted: string | null; // what they answered
  markedCorrect: boolean | null;
  message: string;
  createdAt: number;
  status: "open" | "resolved";
  resolvedAt: number | null;
  resolvedBy: string | null;
}

export interface VoucherRec {
  code: string; // e.g. "RAB-7K2Q-M9XD"
  days: number; // Unlimited time it grants
  createdAt: number;
  createdBy: string;
  note: string; // what it's for, e.g. "Giveaway winner"
  expiresAt: number | null; // last moment it can be redeemed
  revokedAt: number | null;
  redeemedBy: string | null; // player id: a code works once, for one player
  redeemedAt: number | null;
}

export interface AnswerRec {
  raw: string;
  key: string | null; // normalized canonical of the matched answer, null when invalid
  display: string | null;
  at: number;
  timedOut: boolean;
  /** Tier awarded when the answer was given (fixed tiers); kept so later tier corrections don't change it. */
  rarity?: RarityId | null;
}

export interface PlayRec {
  playerId: string;
  date: string;
  startedAt: number;
  finishedAt: number | null;
  servedAt: (number | null)[];
  answers: (AnswerRec | null)[];
  /** A "Did you mean …?" waiting for the player's yes or no (the answer is locked in, only the choice is open). */
  pending?: PendingSuggestion | null;
}

export interface PendingSuggestion {
  index: number; raw: string; key: string; display: string; at: number;
  /** "Which one?": the answers the player picks from (the name fits several, e.g. both Ronaldos). */
  options?: { key: string; display: string; label: string }[];
}

export interface ChallengeRec {
  number: number;
  questionIds: string[];
  createdAt: number;
  generator?: number; // which scheduling algorithm produced it
}

/** Mirror of a Paddle customer, upserted from verified webhooks (keyed by Paddle's ctm_ id). */
export interface PaddleCustomerRec {
  customerId: string;
  email: string;
  playerId: string | null; // linked once a subscription with custom_data.playerId arrives
  createdAt: number;
  updatedAt: number; // Paddle's updated_at; older deliveries are ignored
}

/** Mirror of a Paddle subscription (keyed by Paddle's sub_ id). */
export interface PaddleSubscriptionRec {
  subscriptionId: string;
  customerId: string;
  playerId: string | null; // from custom_data.playerId set at checkout
  ref?: string | null; // from custom_data.ref: the partner whose link brought the buyer (src/lib/partners.ts)
  status: string; // active, trialing, past_due, paused, canceled
  priceId: string;
  productId: string;
  currentPeriodEnd: number | null;
  scheduledChangeAction: string | null; // cancel, pause, resume
  scheduledChangeAt: number | null;
  canceledAt: number | null;
  paymentFailedAt: number | null;
  createdAt: number;
  updatedAt: number; // Paddle's updated_at; older deliveries are ignored
}

/**
 * A question built automatically from Wikidata. Nothing reaches players until an admin approves it;
 * a later refresh that changes the answers waits as `pendingUpdate` until approved too.
 */
export interface GeneratedQuestionRec {
  id: string; // stable per template + parameters, e.g. "wd-both-Q7156-Q8682"
  template: string;
  params: string[]; // Wikidata ids the template was run with
  category: string; // a Category
  difficulty: 1 | 2 | 3;
  text: string;
  answers: string[]; // "Canonical|alias|alias", most popular first
  status: "pending" | "approved" | "rejected";
  fetchedAt: number;
  reviewedAt: number | null;
  reviewedBy: string | null;
  pendingUpdate: { answers: string[]; added: string[]; removed: string[]; fetchedAt: number; familiarity?: Record<string, number> } | null;
  /** Yearly English Wikipedia views per answer (normalized key), measured at harvest; drives fixed tiers. */
  familiarity?: Record<string, number>;
}

/** A browser/phone that opted in to the daily reminder (Web Push), keyed by a hash of its endpoint. */
export interface PushSubRec {
  playerId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  timeZone: string; // IANA, e.g. "Asia/Qatar"
  hour: number; // local hour to send (0-23)
  createdAt: number;
  lastSentDate: string | null; // local date of the last reminder, so one a day at most
  failures: number;
}

/** Instagram auto-replies (src/server/instagram.ts). No comment text is kept beyond the short admin log. */
export interface InstagramState {
  token: { value: string; refreshedAt: number } | null; // refreshed long-lived token (overrides IG_ACCESS_TOKEN)
  paused: boolean;
  posts: Record<string, { questionId: string; enabled: boolean; caption: string; permalink: string; linkedAt: number }>;
  counts: Record<string, Record<string, number>>; // mediaId -> answer key -> how many commenters gave it
  replied: string[]; // recent comment ids already handled (deliveries can repeat)
  log: { at: number; commentId?: string; mediaId: string; username: string; comment: string; reply: string | null; outcome: string }[];
}

/** A trophy: Player of the Week (key = the Monday, "2026-11-09"), Month ("2026-11") or Year ("2026"). */
export type AwardKind = "week" | "month" | "year";
export interface AwardRec { kind: AwardKind; key: string; playerId: string; name: string; points: number; from: string; to: string; settledAt: number }

/** A player's Keepy-Uppy results for one day (arcade mode). */
export interface ArcadeRec { best: number; touches: number; at: number; runs: number; flagged?: number }

/** One DAILY GOLAZO run: five questions (ids), what happened at each, and where it stands (src/server/golazo.ts). */
export interface GolazoRunRec {
  qids: string[]; stage: number; hearts: number; askedAt: number | null;
  res: ("beat" | "miss" | "out")[]; points: number[]; secs: number[]; typed: string[];
  goal: boolean; score: number; done: boolean; startedAt: number;
}
/** A player's DAILY GOLAZO day: up to three runs. `test`: played while the game was locked (admins testing). */
export interface GolazoRec { runs: GolazoRunRec[]; total: number; at: number; test?: boolean }

/**
 * RABONA Manager (src/server/manager/): a player's team. `squad` is the XI in the formation's slot order (GK, DEF…,
 * MID…, FWD…), footballer ids from the market (src/server/manager/players.json); empty slots are null while building.
 */
export interface ManagerTeamRec {
  pid: string; name: string; formation: string; tactic: string; squad: (string | null)[];
  createdAt: number; updatedAt: number; seenAt?: number; // seenAt: the manager last opened the game
  /** The XI as it was at the last kick-off this team played (changes since then count as transfers), and that day. */
  locked: string[] | null; lockedOn: string | null;
  /** The league this season (null before the first season it plays), and the tier it plays in next season. */
  league: string | null; nextTier?: number;
  history: { season: number; tier: number; pos: number; league: string }[];
}
/** A slot in a league: a player's team, or a computer team until a player takes the slot over (from matchday `since`). */
export interface ManagerSlot { pid?: string; bot?: { name: string; seed: string; avatar: string }; since: number }
/** A league of 20 for one season: tier 1 is the top division; `n` numbers the leagues within a tier. */
export interface ManagerLeagueRec { id: string; season: number; tier: number; n: number; slots: ManagerSlot[]; createdAt: number }
/**
 * One matchday of one league (a row per league per day): the results [home slot, away slot, home goals, away goals,
 * events] and every side's lineup at kick-off [formation, tactic, ...11 footballer ids].
 */
export interface ManagerDayRec { md: number; at: number; matches: [number, number, number, number, unknown[]][]; lineups: Record<number, string[]> }
/** Where the calendar has got to: the last day played (or checked), and the seasons formed and finished. */
export interface ManagerState { settled: string | null; formed: number; ended: number }

/** A Paddle payment made by a player a partner brought in (src/server/partners.ts). Amounts in the currency's smallest unit. */
export interface PartnerSaleRec {
  ref: string; playerId: string | null; transactionId: string; subscriptionId: string | null; at: number;
  currency: string; total: number; earnings: number | null; refunded?: boolean;
  /** Which plan was paid for (the share is worked out on its PAYOUT_BASE, src/lib/partners.ts). */
  plan?: "monthly" | "yearly" | "lifetime" | null;
}

interface DB {
  version: 1;
  players: Record<string, PlayerRec>;
  plays: Record<string, Record<string, PlayRec>>; // date -> playerId -> play
  arcade: Record<string, Record<string, ArcadeRec>>; // date -> playerId -> Keepy-Uppy best (one row per day, like plays)
  golazo: Record<string, Record<string, GolazoRec>>; // date -> playerId -> DAILY GOLAZO runs (one row per day, like plays)
  /** RABONA Manager: teams by player (a row each), leagues by id (a row each), matchdays by date then league (a row each). */
  managerTeams: Record<string, ManagerTeamRec>;
  managerLeagues: Record<string, ManagerLeagueRec>;
  managerDays: Record<string, Record<string, ManagerDayRec>>;
  manager?: ManagerState;
  /** Payments credited to partners, by Paddle transaction id (recorded once each). */
  partnerSales: Record<string, PartnerSaleRec>;
  /** Visits through each partner's link: partner id → UTC date → count (browsers only; link previews don't count). */
  partnerClicks: Record<string, Record<string, number>>;
  accounts: Record<string, string>; // "provider:providerAccountId" -> playerId
  challenges: Record<string, ChallengeRec>; // UTC date -> the seven questions every player gets
  unlimitedAnswers: Record<string, Record<string, number>>; // questionId -> answer key -> count
  paddleCustomers: Record<string, PaddleCustomerRec>;
  paddleSubscriptions: Record<string, PaddleSubscriptionRec>;
  paddleEvents: string[]; // recent processed event ids (deliveries are at-least-once)
  generatedQuestions: Record<string, GeneratedQuestionRec>;
  pushSubs: Record<string, PushSubRec>;
  instagram: InstagramState;
  /** Founder's Passes sold: Paddle transaction id (or "test:<player>") → buyer. Its size is the number sold. */
  lifetimePasses: Record<string, { playerId: string; at: number }>;
  /** Accepted answers added by an admin to any question (hand-written, reserve, harvested): id → answers. */
  extraAnswers: Record<string, string[]>;
  /** Accepted answers an admin removed as wrong (canonical names): id → names. Answers already given keep their points. */
  removedAnswers: Record<string, string[]>;
  /** How familiar added answers are (yearly Wikipedia views, kb/added-views.ts): question id → answer key → views. */
  extraViews?: Record<string, Record<string, number>>;
  /** One-time data corrections already applied (src/server/fixes.ts). */
  fixes?: string[];
  /** Question reports from players (src/server/reports.ts): id → report. */
  reports: Record<string, ReportRec>;
  /** Single-use voucher codes for free Unlimited time: code → record. */
  vouchers: Record<string, VoucherRec>;
  /** Wrong answers typed in Unlimited (daily ones are read from plays): question id → normalized answer → count. */
  unlimitedMisses: Record<string, Record<string, { raw: string; n: number }>>;
  /** Common misses an admin said aren't a spelling of any answer: "questionId|normalized". */
  missesDismissed: Record<string, number>;
  /** Admin corrections to answers' fixed rarity tiers: question id → answer key → tier. */
  tierOverrides: Record<string, Record<string, RarityId>>;
  /** Coin payouts already made for a finished day or an award ("daily:2026-11-10", "keepy:…", "award:week:…"). */
  payouts: Record<string, number>;
  /** Player of the Week / Month / Year winners (src/server/awards.ts), by period key. */
  awards: Record<AwardKind, Record<string, AwardRec>>;
  /** 3 once games from the old crowd scoring have been rescored with fixed tiers (service.ts). */
  scoringVersion?: number;
}

export const DATA_FILE = process.env.RABONA_DATA_FILE ?? path.join(process.cwd(), ".data", "rabona.json");
const FILE = DATA_FILE;

/**
 * With DATABASE_URL set (e.g. a free Neon Postgres), the document is kept in the table rabona_rows, one row per
 * item so a save only sends what changed: "p:<playerId>" per player, "play:<date>:<playerId>" per daily game,
 * "arc:<date>:<playerId>" per Keepy-Uppy result, "glz:<date>:<playerId>" per DAILY GOLAZO day, RABONA Manager's
 * "mgt:<playerId>" per team, "mgl:<leagueId>" per league and "mgd:<date>:<leagueId>" per matchday, and "k:<section>"
 * for each smaller section ("k:accounts", ...).
 * The app holds everything in memory and runs as a single instance.
 * Older layouts are only read once, to convert them, and are then left untouched: rabona_parts (one row per
 * section and per day of games, until Nov 2026; scripts/rows-to-parts.ts rebuilds it for a rollback) and the
 * original single row rabona_state.
 */
const DATABASE_URL = process.env.DATABASE_URL || "";
export const STORAGE: "postgres" | "file" = DATABASE_URL ? "postgres" : "file";

/** True when data survives a redeploy: a database, or a file on an explicitly configured volume path. */
export const PERSISTENT_STORAGE = STORAGE === "postgres" || !!process.env.RABONA_DATA_FILE;
if (process.env.NODE_ENV === "production" && !PERSISTENT_STORAGE) {
  console.warn(
    "[rabona] Neither DATABASE_URL nor RABONA_DATA_FILE is set. Data is being written inside the app folder and will be LOST " +
      "on the next deploy. Set DATABASE_URL to a Postgres database, or attach a disk and set RABONA_DATA_FILE.",
  );
}

type Sql = postgres.Sql;
type G = { __rabonaDb?: DB; __rabonaQueue?: Promise<unknown>; __rabonaSql?: Sql; __rabonaTable?: Promise<unknown>; __rabonaLoading?: Promise<DB> };
const g = globalThis as G;

function sql(): Sql {
  // prepare: false — Neon's pooled URL (-pooler) goes through PgBouncer in transaction mode, which can't
  // hold named prepared statements across transactions.
  g.__rabonaSql ??= postgres(DATABASE_URL, { max: 3, idle_timeout: 20, connect_timeout: 15, prepare: false, onnotice: () => {} });
  return g.__rabonaSql;
}
async function ensureTable() {
  g.__rabonaTable ??= (async () => {
    await sql()`create table if not exists rabona_state (id int primary key, data jsonb not null, updated_at timestamptz not null default now())`;
    await sql()`create table if not exists rabona_parts (key text primary key, data jsonb not null, updated_at timestamptz not null default now())`;
    await sql()`create table if not exists rabona_rows (key text primary key, data jsonb not null, updated_at timestamptz not null default now())`;
  })();
  await g.__rabonaTable;
}

// ---------- row storage ----------
// Shared through globalThis like the document itself: Next.js can load this module more than once (one copy
// per route bundle), and every copy must agree on what has been saved.
/**
 * checked = rows compared; prepareMs = time spent comparing them (without the pauses for other requests);
 * dbMs = time the database write took. In the 10-minute totals, prepareMs and dbMs are the longest single save.
 */
type SaveStats = { saves: number; rows: number; deleted: number; bytes: number; since: number; checked: number; prepareMs: number; dbMs: number };
type LoadedFrom = "file" | "empty" | "rabona_rows" | "rabona_parts" | "rabona_state" | "rabona_parts (again)";
type SaveState = {
  rows: Map<string, string>; touchedDays: Set<string>; writeAllDays: boolean; replaceAll: boolean;
  stats: SaveStats; lastSave: SaveStats; loadedFrom: LoadedFrom | null;
};
const freshStats = (): SaveStats => ({ saves: 0, rows: 0, deleted: 0, bytes: 0, since: Date.now(), checked: 0, prepareMs: 0, dbMs: 0 });
const SV = ((globalThis as { __rabonaRows?: SaveState }).__rabonaRows ??= {
  rows: new Map(), touchedDays: new Set(), writeAllDays: false, replaceAll: false, stats: freshStats(), lastSave: freshStats(), loadedFrom: null,
});
/** What each row looked like when last saved or loaded (sha1 of its JSON), so unchanged rows are skipped. */
const savedRows = SV.rows;
/** Days of games to check on the next save besides today and yesterday (e.g. after deleting an account). */
const touchedDays = SV.touchedDays;

const sha = (s: string) => createHash("sha1").update(s).digest("hex");
const asObj = <T,>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;

/** Mark days of games whose rows must be rewritten on the next save (they're normally left alone once past). */
export function touchPlayDays(days: Iterable<string>) { for (const d of days) touchedDays.add(d); }

/** Row keys. Dates are YYYY-MM-DD (no colon), so the first colon after the prefix ends the date. */
const PLAYER = "p:", PLAY = "play:", ARC = "arc:", GLZ = "glz:", SECTION = "k:", MGT = "mgt:", MGL = "mgl:", MGD = "mgd:";
const SPLIT = new Set(["players", "plays", "arcade", "golazo", "managerTeams", "managerLeagues", "managerDays"]); // kept as one row per item, not as a section row
const dayKey = (prefix: string, key: string) => {
  const i = key.indexOf(":", prefix.length);
  return { day: key.slice(prefix.length, i), id: key.slice(i + 1) };
};

async function loadRows(): Promise<DB | null> {
  const rows = await sql()<{ key: string; data: unknown }[]>`select key, data from rabona_rows`;
  if (!rows.length) return null;
  const db = { ...emptyDb(), players: {}, plays: {}, arcade: {}, golazo: {}, managerTeams: {}, managerLeagues: {}, managerDays: {} } as unknown as Record<string, unknown> & DB;
  for (const r of rows) {
    const data = asObj<unknown>(r.data);
    if (r.key.startsWith(PLAYER)) db.players[r.key.slice(PLAYER.length)] = data as PlayerRec;
    else if (r.key.startsWith(PLAY)) { const { day, id } = dayKey(PLAY, r.key); (db.plays[day] ??= {})[id] = data as PlayRec; }
    else if (r.key.startsWith(ARC)) { const { day, id } = dayKey(ARC, r.key); (db.arcade[day] ??= {})[id] = data as ArcadeRec; }
    else if (r.key.startsWith(GLZ)) { const { day, id } = dayKey(GLZ, r.key); (db.golazo[day] ??= {})[id] = data as GolazoRec; }
    else if (r.key.startsWith(MGT)) db.managerTeams[r.key.slice(MGT.length)] = data as ManagerTeamRec;
    else if (r.key.startsWith(MGL)) db.managerLeagues[r.key.slice(MGL.length)] = data as ManagerLeagueRec;
    else if (r.key.startsWith(MGD)) { const { day, id } = dayKey(MGD, r.key); (db.managerDays[day] ??= {})[id] = data as ManagerDayRec; }
    else if (r.key.startsWith(SECTION)) (db as Record<string, unknown>)[r.key.slice(SECTION.length)] = data;
    else continue;
    savedRows.set(r.key, sha(JSON.stringify(data)));
  }
  return db;
}

/** The previous layout (rabona_parts): read once to convert it, never written again. */
async function loadParts(): Promise<DB | null> {
  const rows = await sql()<{ key: string; data: unknown }[]>`select key, data from rabona_parts`;
  if (!rows.length) return null;
  const db = { ...emptyDb(), plays: {}, arcade: {} } as unknown as Record<string, unknown> & DB;
  for (const r of rows) {
    const data = asObj<unknown>(r.data);
    if (r.key.startsWith("plays:")) db.plays[r.key.slice(6)] = data as Record<string, PlayRec>;
    else if (r.key.startsWith("arcade:")) db.arcade[r.key.slice(7)] = data as Record<string, ArcadeRec>;
    else if (r.key.startsWith("k:")) (db as Record<string, unknown>)[r.key.slice(2)] = data;
  }
  return db;
}

const CHUNK = 500; // rows per statement
/**
 * Comparing every row takes a while on a small server, and Node can't answer requests meanwhile. So the comparison
 * runs in slices of about this many ms, letting waiting requests through in between. Changes made during a pause
 * are fine: each row is captured whole when it is compared, and anything changed later is caught by the next save.
 */
const SLICE_MS = 15;

/**
 * Save the rows that changed since the last save. Players and the small sections are always checked; days of
 * games only for today, yesterday and days marked with touchPlayDays() (all days when converting). Rows that
 * disappeared from a checked part (a deleted account, games moved to an anonymous id) are deleted.
 */
async function saveRowsNow(db: DB) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const writeAll = SV.writeAllDays;
  const replace = SV.replaceAll; // converting again: every row is rewritten and rows not in `db` are removed
  if (replace) savedRows.clear();
  const touched = [...touchedDays];
  const days = writeAll ? [...new Set([...Object.keys(db.plays ?? {}), ...Object.keys(db.arcade ?? {}), ...Object.keys(db.golazo ?? {}), ...Object.keys(db.managerDays ?? {})])] : [...new Set([today, yesterday, ...touched])];

  const changed: { key: string; json: string; hash: string }[] = [];
  const present = new Set<string>();
  let sliceStart = performance.now(), prepareMs = 0, checked = 0;
  const consider = async (key: string, value: unknown) => {
    present.add(key);
    const json = JSON.stringify(value ?? null);
    const hash = sha(json);
    if (savedRows.get(key) !== hash) changed.push({ key, json, hash });
    if (++checked % 64 === 0 && performance.now() - sliceStart >= SLICE_MS) {
      prepareMs += performance.now() - sliceStart;
      await new Promise<void>((resolve) => setImmediate(resolve));
      sliceStart = performance.now();
    }
  };
  for (const [k, v] of Object.entries(db)) if (!SPLIT.has(k)) await consider(SECTION + k, v);
  for (const [id, p] of Object.entries(db.players ?? {})) await consider(PLAYER + id, p);
  for (const [id, t] of Object.entries(db.managerTeams ?? {})) await consider(MGT + id, t);
  for (const [id, l] of Object.entries(db.managerLeagues ?? {})) await consider(MGL + id, l);
  const dayPrefixes: string[] = [];
  for (const d of days) {
    dayPrefixes.push(`${PLAY}${d}:`, `${ARC}${d}:`, `${GLZ}${d}:`, `${MGD}${d}:`);
    for (const [id, p] of Object.entries(db.plays?.[d] ?? {})) await consider(`${PLAY}${d}:${id}`, p);
    for (const [id, a] of Object.entries(db.arcade?.[d] ?? {})) await consider(`${ARC}${d}:${id}`, a);
    for (const [id, z] of Object.entries(db.golazo?.[d] ?? {})) await consider(`${GLZ}${d}:${id}`, z);
    for (const [id, m] of Object.entries(db.managerDays?.[d] ?? {})) await consider(`${MGD}${d}:${id}`, m);
  }
  // Rows saved earlier that are gone now, within the parts checked above (past days that weren't checked are kept).
  const gone: string[] = [];
  for (const key of savedRows.keys()) {
    if (present.has(key)) continue;
    if (key.startsWith(PLAYER) || key.startsWith(SECTION) || key.startsWith(MGT) || key.startsWith(MGL) || dayPrefixes.some((p) => key.startsWith(p))) gone.push(key);
  }
  prepareMs += performance.now() - sliceStart;

  const dbStart = performance.now();
  if (changed.length || gone.length || replace) {
    await sql().begin(async (tx) => {
      if (replace) await tx`delete from rabona_rows`; // same transaction: a failure leaves the old rows in place
      for (let i = 0; i < changed.length; i += CHUNK) {
        const part = changed.slice(i, i + CHUNK);
        // Sent as text and cast, so Postgres parses each one into a JSON object (a bare ::jsonb would store a string).
        await tx`insert into rabona_rows (key, data, updated_at)
          select k, j::jsonb, now() from unnest(${tx.array(part.map((c) => c.key))}::text[], ${tx.array(part.map((c) => c.json))}::text[]) as t(k, j)
          on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at`;
      }
      for (let i = 0; i < gone.length; i += CHUNK) {
        await tx`delete from rabona_rows where key = any(${tx.array(gone.slice(i, i + CHUNK))}::text[])`;
      }
    });
    for (const c of changed) savedRows.set(c.key, c.hash);
    for (const key of gone) savedRows.delete(key);
  }
  // Only forget the days this save covered: a day touched while it ran is checked next time.
  for (const d of touched) touchedDays.delete(d);
  if (writeAll) SV.writeAllDays = false;
  if (replace) SV.replaceAll = false;

  const dbMs = Math.round(performance.now() - dbStart);
  prepareMs = Math.round(prepareMs);

  const bytes = changed.reduce((n, c) => n + c.key.length + c.json.length, 0);
  SV.lastSave = { saves: 1, rows: changed.length, deleted: gone.length, bytes, since: Date.now(), checked, prepareMs, dbMs };
  const st = SV.stats;
  st.saves++; st.rows += changed.length; st.deleted += gone.length; st.bytes += bytes; st.checked = checked;
  st.prepareMs = Math.max(st.prepareMs, prepareMs); st.dbMs = Math.max(st.dbMs, dbMs);
  if (Date.now() - st.since >= 10 * 60_000) {
    console.log(`[rabona] saves in the last ${Math.round((Date.now() - st.since) / 60_000)} min: ${st.saves}, ` +
      `${st.rows} rows written, ${st.deleted} deleted, ${(st.bytes / 1e6).toFixed(2)} MB sent; ` +
      `longest: comparing ${st.prepareMs} ms (${st.checked} rows), database ${st.dbMs} ms`);
    SV.stats = freshStats();
  }
}

/** What the last database save wrote (rows, deleted rows, bytes of JSON sent). For checks and scripts. */
export function lastSaveStats(): SaveStats { return { ...SV.lastSave }; }
/** Where the data in memory was loaded from at start-up (null until it is loaded). For checks and scripts. */
export function loadedFrom(): LoadedFrom | null { return SV.loadedFrom; }
/** Forget the data in memory and what was saved, as after a restart (scripts/check-store.ts only). */
export function resetMemoryForChecks() {
  g.__rabonaDb = undefined; g.__rabonaLoading = undefined;
  savedRows.clear(); touchedDays.clear(); SV.writeAllDays = false; SV.replaceAll = false; SV.loadedFrom = null;
}

const emptyDb = (): DB => ({
  version: 1, players: {}, plays: {}, accounts: {}, unlimitedAnswers: {}, challenges: {},
  paddleCustomers: {}, paddleSubscriptions: {}, paddleEvents: [], generatedQuestions: {}, pushSubs: {},
  instagram: { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] },
  tierOverrides: {}, vouchers: {}, lifetimePasses: {}, reports: {}, extraAnswers: {}, removedAnswers: {}, unlimitedMisses: {}, missesDismissed: {}, arcade: {}, golazo: {}, partnerSales: {}, partnerClicks: {},
  managerTeams: {}, managerLeagues: {}, managerDays: {},
  awards: { week: {}, month: {}, year: {} }, payouts: {},
});

async function readFileDb(): Promise<DB | null> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    return null;
  }
}

async function loadFromStorage(): Promise<DB> {
  if (STORAGE !== "postgres") { SV.loadedFrom = "file"; return (await readFileDb()) ?? emptyDb(); }
  await ensureTable();
  const fromRows = await loadRows();
  if (fromRows) {
    // Safeguard: if rabona_parts was saved after the newest row, a version from before row storage ran after the
    // conversion (a deploy that failed after converting, or a rollback) and has newer data. Convert it again.
    const [t] = await sql()<{ parts_at: Date | null; rows_at: Date | null }[]>`
      select (select max(updated_at) from rabona_parts) as parts_at, (select max(updated_at) from rabona_rows) as rows_at`;
    if (!(t.parts_at && t.rows_at && t.parts_at > t.rows_at)) { SV.loadedFrom = "rabona_rows"; return fromRows; }
    console.warn(`[rabona] rabona_parts was saved after rabona_rows (${t.parts_at.toISOString()} > ${t.rows_at.toISOString()}): ` +
      "an older version ran after row storage started. Converting rabona_parts again; rabona_rows is replaced.");
    const parts = await loadParts();
    if (parts) return convert(parts, "rabona_parts (again)", true);
    SV.loadedFrom = "rabona_rows";
    return fromRows;
  }
  // First start on row storage: convert the previous layout (rabona_parts, or else the original single row
  // rabona_state). The old table is only read and is left as it is, as a fallback.
  let db = await loadParts();
  let from: LoadedFrom = "rabona_parts";
  if (!db) {
    const rows = await sql()<{ data: DB | string }[]>`select data from rabona_state where id = 1`;
    const stored = rows[0]?.data;
    // An empty database starts empty: never copy a local data file into it (that would push local test
    // players into a shared or production branch).
    db = typeof stored === "string" ? (JSON.parse(stored) as DB) : (stored ?? null);
    from = "rabona_state";
  }
  if (!db) { SV.loadedFrom = "empty"; return emptyDb(); }
  return convert(db, from, false);
}

/** Save a whole document as rows (all days); `replace` also removes rows that aren't in it, in the same transaction. */
async function convert(db: DB, from: LoadedFrom, replace: boolean): Promise<DB> {
  SV.writeAllDays = true;
  SV.replaceAll = replace;
  await saveRowsNow(db);
  const st = lastSaveStats();
  console.log(`[rabona] converted ${from} to row storage: ${st.rows} rows (${Object.keys(db.players ?? {}).length} players, ` +
    `${Object.keys(db.plays ?? {}).length} days of games)`);
  SV.loadedFrom = from;
  return db;
}

async function load(): Promise<DB> {
  if (!g.__rabonaDb) {
    g.__rabonaLoading ??= loadFromStorage();
    g.__rabonaDb = await g.__rabonaLoading;
  }
  // Fill collections added in later versions (also for a server whose data was loaded before an upgrade).
  g.__rabonaDb.accounts ??= {};
  g.__rabonaDb.unlimitedAnswers ??= {};
  g.__rabonaDb.challenges ??= {};
  g.__rabonaDb.paddleCustomers ??= {};
  g.__rabonaDb.paddleSubscriptions ??= {};
  g.__rabonaDb.paddleEvents ??= [];
  g.__rabonaDb.generatedQuestions ??= {};
  g.__rabonaDb.pushSubs ??= {};
  g.__rabonaDb.tierOverrides ??= {};
  g.__rabonaDb.vouchers ??= {};
  g.__rabonaDb.lifetimePasses ??= {};
  g.__rabonaDb.reports ??= {};
  g.__rabonaDb.extraAnswers ??= {};
  g.__rabonaDb.removedAnswers ??= {};
  g.__rabonaDb.extraViews ??= {};
  g.__rabonaDb.unlimitedMisses ??= {};
  g.__rabonaDb.missesDismissed ??= {};
  g.__rabonaDb.arcade ??= {};
  g.__rabonaDb.golazo ??= {};
  g.__rabonaDb.managerTeams ??= {};
  g.__rabonaDb.managerLeagues ??= {};
  g.__rabonaDb.managerDays ??= {};
  g.__rabonaDb.partnerSales ??= {};
  g.__rabonaDb.partnerClicks ??= {};
  g.__rabonaDb.awards ??= { week: {}, month: {}, year: {} };
  g.__rabonaDb.payouts ??= {};
  g.__rabonaDb.instagram ??= { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] };
  return g.__rabonaDb;
}

async function persist(db: DB) {
  if (STORAGE === "postgres") {
    await saveRowsNow(db);
    return;
  }
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, FILE);
}

/**
 * Write-behind saving. The document lives in memory, so a change is visible to every request as soon as
 * `fn` returns; the copy in the database is brought up to date a moment later, with all changes made in the
 * meantime folded into one write. Players never wait for the database (or for a sleeping Neon compute to wake).
 * A failed write is retried; on shutdown (deploys send SIGTERM) pending changes are flushed first.
 * The delay is 2 s (was 300 ms): every save hashes each player and each of today's games (tens of thousands of
 * rows) to find what changed, so folding changes into fewer saves keeps that CPU cost and the round trips to Neon
 * down. A crash can lose up to 2 s of changes.
 */
const FLUSH_DELAY_MS = 2000;
const RETRY_MS = 3000;
type Flush = { dirty: boolean; timer: ReturnType<typeof setTimeout> | null; running: Promise<void> | null; hooked: boolean };
const F = ((globalThis as { __rabonaFlush?: Flush }).__rabonaFlush ??= { dirty: false, timer: null, running: null, hooked: false });

async function flush(): Promise<void> {
  F.timer = null;
  if (F.running) await F.running;
  if (!F.dirty || !g.__rabonaDb) return;
  F.dirty = false;
  const t0 = Date.now();
  F.running = persist(g.__rabonaDb)
    .then(() => {
      const ms = Date.now() - t0;
      if (ms <= 1500) return;
      const s = SV.lastSave;
      console.warn(`[rabona] slow save: ${ms} ms (comparing ${s.checked} rows: ${s.prepareMs} ms of work, ` +
        `database: ${s.dbMs} ms for ${s.rows} rows written, ${s.deleted} deleted)`);
    })
    .catch((e) => {
      console.error("[rabona] save failed, retrying:", (e as Error).message);
      F.dirty = true;
      F.timer ??= setTimeout(flush, RETRY_MS);
    })
    .finally(() => { F.running = null; });
  await F.running;
}

function scheduleFlush() {
  F.dirty = true;
  F.timer ??= setTimeout(flush, FLUSH_DELAY_MS);
  if (!F.hooked) {
    F.hooked = true;
    const onExit = async () => { await flushNow().catch(() => {}); process.exit(0); };
    process.once("SIGTERM", onExit);
    process.once("SIGINT", onExit);
  }
}

/** Write any pending changes now (shutdown, tests). */
export async function flushNow(): Promise<void> {
  if (F.timer) { clearTimeout(F.timer); F.timer = null; }
  await flush();
}

/** Serialise all mutations so concurrent requests can't interleave read-modify-write. */
export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await load();
    const out = await fn(db);
    scheduleFlush();
    return out;
  };
  const p = (g.__rabonaQueue ?? Promise.resolve()).then(run, run);
  g.__rabonaQueue = p.catch(() => undefined);
  return p;
}

export async function read<T>(fn: (db: DB) => T): Promise<T> {
  await (g.__rabonaQueue ?? Promise.resolve());
  return fn(await load());
}

/**
 * For the health check: can we reach the configured storage and write to it? Render polls this every few
 * seconds, so a good answer is reused for a few minutes; otherwise the free Neon compute could never sleep.
 */
let healthyUntil = 0;
export async function storageWritable(): Promise<boolean> {
  if (Date.now() < healthyUntil && !F.dirty) return true;
  const ok = await checkStorage();
  if (ok) healthyUntil = Date.now() + 4 * 60_000;
  return ok;
}

async function checkStorage(): Promise<boolean> {
  try {
    if (STORAGE === "postgres") {
      await ensureTable();
      await sql()`select 1`;
    } else {
      await fs.mkdir(path.dirname(FILE), { recursive: true });
      await fs.access(path.dirname(FILE), fs.constants.W_OK);
    }
    return true;
  } catch (e) {
    console.error("[rabona] storage check failed:", (e as Error).message);
    return false;
  }
}
