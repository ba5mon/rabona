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
  /** Unlimited granted by a voucher code (no billing): active until `until`. Separate from the Paddle subscription. */
  voucher?: { code: string; until: number; redeemedAt: number };
  unlimited?: UnlimitedState;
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

/** A player's Keepy-Uppy results for one day (arcade mode). */
export interface ArcadeRec { best: number; touches: number; at: number; runs: number; flagged?: number }

interface DB {
  version: 1;
  players: Record<string, PlayerRec>;
  plays: Record<string, Record<string, PlayRec>>; // date -> playerId -> play
  arcade: Record<string, Record<string, ArcadeRec>>; // date -> playerId -> Keepy-Uppy best (one row per day, like plays)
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
  /** 3 once games from the old crowd scoring have been rescored with fixed tiers (service.ts). */
  scoringVersion?: number;
}

export const DATA_FILE = process.env.RABONA_DATA_FILE ?? path.join(process.cwd(), ".data", "rabona.json");
const FILE = DATA_FILE;

/**
 * With DATABASE_URL set (e.g. a free Neon Postgres), the document is kept in the table rabona_parts, split so a
 * save only rewrites what changed: one row per top-level section ("k:players", "k:challenges", ...) and one row
 * per day of games ("plays:2026-11-04"). The app holds everything in memory and runs as a single instance.
 * The original single-row table rabona_state is only read once, to convert it, and is then left untouched.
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
  })();
  await g.__rabonaTable;
}

// ---------- split storage ----------
const PLAYS = "plays:";
const ARCADE = "arcade:"; // Keepy-Uppy results, one row per day like the games
// Shared through globalThis like the document itself: Next.js can load this module more than once (one copy
// per route bundle), and every copy must agree on what has been saved.
type SaveState = { saved: Map<string, string>; touchedDays: Set<string>; writeAllDays: boolean };
const SV = ((globalThis as { __rabonaSave?: SaveState }).__rabonaSave ??= { saved: new Map(), touchedDays: new Set(), writeAllDays: false });
/** What each part looked like when last saved (sha1 of its JSON), so unchanged parts are skipped. */
const saved = SV.saved;
/** Days of games to check on the next save besides today and yesterday (e.g. after deleting an account). */
const touchedDays = SV.touchedDays;

const sha = (s: string) => createHash("sha1").update(s).digest("hex");
const asObj = <T,>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;

/** Mark days of games whose rows must be rewritten on the next save (they're normally left alone once past). */
export function touchPlayDays(days: Iterable<string>) { for (const d of days) touchedDays.add(d); }

async function loadParts(): Promise<DB | null> {
  const rows = await sql()<{ key: string; data: unknown }[]>`select key, data from rabona_parts`;
  if (!rows.length) return null;
  const db = { ...emptyDb(), plays: {}, arcade: {} } as unknown as Record<string, unknown> & DB;
  for (const r of rows) {
    const data = asObj<unknown>(r.data);
    if (r.key.startsWith(PLAYS)) db.plays[r.key.slice(PLAYS.length)] = data as Record<string, PlayRec>;
    else if (r.key.startsWith(ARCADE)) db.arcade[r.key.slice(ARCADE.length)] = data as Record<string, ArcadeRec>;
    else if (r.key.startsWith("k:")) (db as Record<string, unknown>)[r.key.slice(2)] = data;
    saved.set(r.key, sha(JSON.stringify(data)));
  }
  return db;
}

async function savePartsNow(db: DB) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const changed: { key: string; json: string }[] = [];
  const consider = (key: string, value: unknown) => {
    const json = JSON.stringify(value ?? null);
    const h = sha(json);
    if (saved.get(key) !== h) changed.push({ key, json });
    return h;
  };
  const hashes = new Map<string, string>();
  for (const [k, v] of Object.entries(db)) if (k !== "plays" && k !== "arcade") hashes.set(`k:${k}`, consider(`k:${k}`, v));
  const days = SV.writeAllDays ? [...new Set([...Object.keys(db.plays), ...Object.keys(db.arcade ?? {})])] : [...new Set([today, yesterday, ...touchedDays])];
  for (const d of days) {
    if (db.plays[d]) hashes.set(PLAYS + d, consider(PLAYS + d, db.plays[d]));
    if (db.arcade?.[d]) hashes.set(ARCADE + d, consider(ARCADE + d, db.arcade[d]));
  }
  if (!changed.length) { touchedDays.clear(); SV.writeAllDays = false; return; }
  const s = sql();
  await s.begin(async (tx) => {
    for (const c of changed) {
      // Sent as text and cast, so Postgres parses it into a JSON object (a bare ::jsonb would store a JSON string).
      await tx`insert into rabona_parts (key, data, updated_at) values (${c.key}, (${c.json}::text)::jsonb, now())
        on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at`;
    }
  });
  for (const c of changed) saved.set(c.key, hashes.get(c.key)!);
  touchedDays.clear();
  SV.writeAllDays = false;
}

const emptyDb = (): DB => ({
  version: 1, players: {}, plays: {}, accounts: {}, unlimitedAnswers: {}, challenges: {},
  paddleCustomers: {}, paddleSubscriptions: {}, paddleEvents: [], generatedQuestions: {}, pushSubs: {},
  instagram: { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] },
  tierOverrides: {}, vouchers: {}, lifetimePasses: {}, reports: {}, extraAnswers: {}, unlimitedMisses: {}, missesDismissed: {}, arcade: {},
});

async function readFileDb(): Promise<DB | null> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    return null;
  }
}

async function loadFromStorage(): Promise<DB> {
  if (STORAGE !== "postgres") return (await readFileDb()) ?? emptyDb();
  await ensureTable();
  const parts = await loadParts();
  if (parts) return parts;
  // First start on split storage: convert the old single row (kept as it is, as a fallback) and save every part.
  const rows = await sql()<{ data: DB | string }[]>`select data from rabona_state where id = 1`;
  const stored = rows[0]?.data;
  // An empty database starts empty: never copy a local data file into it (that would push local test
  // players into a shared or production branch).
  const db = (typeof stored === "string" ? (JSON.parse(stored) as DB) : stored) ?? emptyDb();
  if (stored) {
    SV.writeAllDays = true;
    await savePartsNow(db);
    console.log(`[rabona] converted the single-row data to split storage (${Object.keys(db.plays).length} days of games)`);
  }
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
  g.__rabonaDb.unlimitedMisses ??= {};
  g.__rabonaDb.missesDismissed ??= {};
  g.__rabonaDb.arcade ??= {};
  g.__rabonaDb.instagram ??= { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] };
  return g.__rabonaDb;
}

async function persist(db: DB) {
  if (STORAGE === "postgres") {
    await savePartsNow(db);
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
 * The delay is 2 s (was 300 ms): each save re-sends whole sections (today's games are several MB), so folding
 * more changes into one write cuts the outbound traffic to Neon. A crash can lose up to 2 s of changes.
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
    .then(() => { const ms = Date.now() - t0; if (ms > 1500) console.warn(`[rabona] slow save: ${ms} ms`); })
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
