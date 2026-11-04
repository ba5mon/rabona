import "server-only";
import { promises as fs } from "fs";
import path from "path";
import postgres from "postgres";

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
  createdAt: number;
  account?: { key: string; provider: string; email: string | null; name: string | null; image: string | null; linkedAt: number };
  nameChosen?: boolean; // set once the player picks or confirms a name (ends the first-visit name prompt)
  subscription?: Subscription;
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
  current: { qid: string; servedAt: number; answered: boolean } | null;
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

export interface AnswerRec {
  raw: string;
  key: string | null; // normalized canonical of the matched answer, null when invalid
  display: string | null;
  at: number;
  timedOut: boolean;
}

export interface PlayRec {
  playerId: string;
  date: string;
  startedAt: number;
  finishedAt: number | null;
  servedAt: (number | null)[];
  answers: (AnswerRec | null)[];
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
  pendingUpdate: { answers: string[]; added: string[]; removed: string[]; fetchedAt: number } | null;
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

interface DB {
  version: 1;
  players: Record<string, PlayerRec>;
  plays: Record<string, Record<string, PlayRec>>; // date -> playerId -> play
  accounts: Record<string, string>; // "provider:providerAccountId" -> playerId
  challenges: Record<string, ChallengeRec>; // UTC date -> the seven questions every player gets
  unlimitedAnswers: Record<string, Record<string, number>>; // questionId -> answer key -> count
  paddleCustomers: Record<string, PaddleCustomerRec>;
  paddleSubscriptions: Record<string, PaddleSubscriptionRec>;
  paddleEvents: string[]; // recent processed event ids (deliveries are at-least-once)
  generatedQuestions: Record<string, GeneratedQuestionRec>;
  pushSubs: Record<string, PushSubRec>;
  instagram: InstagramState;
}

export const DATA_FILE = process.env.RABONA_DATA_FILE ?? path.join(process.cwd(), ".data", "rabona.json");
const FILE = DATA_FILE;

/**
 * With DATABASE_URL set (e.g. a free Neon Postgres), the same document is kept in one jsonb row instead of
 * the file. The app holds it in memory and writes it back after every mutation, so run a single instance.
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
type G = { __rabonaDb?: DB; __rabonaQueue?: Promise<unknown>; __rabonaSql?: Sql; __rabonaTable?: Promise<unknown> };
const g = globalThis as G;

function sql(): Sql {
  // prepare: false — Neon's pooled URL (-pooler) goes through PgBouncer in transaction mode, which can't
  // hold named prepared statements across transactions.
  g.__rabonaSql ??= postgres(DATABASE_URL, { max: 3, idle_timeout: 20, connect_timeout: 15, prepare: false, onnotice: () => {} });
  return g.__rabonaSql;
}
async function ensureTable() {
  g.__rabonaTable ??= sql()`create table if not exists rabona_state (id int primary key, data jsonb not null, updated_at timestamptz not null default now())`;
  await g.__rabonaTable;
}

const emptyDb = (): DB => ({
  version: 1, players: {}, plays: {}, accounts: {}, unlimitedAnswers: {}, challenges: {},
  paddleCustomers: {}, paddleSubscriptions: {}, paddleEvents: [], generatedQuestions: {}, pushSubs: {},
  instagram: { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] },
});

async function readFileDb(): Promise<DB | null> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    return null;
  }
}

async function load(): Promise<DB> {
  if (!g.__rabonaDb) {
    if (STORAGE === "postgres") {
      await ensureTable();
      const rows = await sql()<{ data: DB | string }[]>`select data from rabona_state where id = 1`;
      const stored = rows[0]?.data;
      // An empty database starts empty: never copy a local data file into it (that would push local test
      // players into a shared or production branch).
      g.__rabonaDb = (typeof stored === "string" ? (JSON.parse(stored) as DB) : stored) ?? emptyDb();
    } else {
      g.__rabonaDb = (await readFileDb()) ?? emptyDb();
    }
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
  g.__rabonaDb.instagram ??= { token: null, paused: false, posts: {}, counts: {}, replied: [], log: [] };
  return g.__rabonaDb;
}

async function persist(db: DB) {
  if (STORAGE === "postgres") {
    const s = sql();
    await s`insert into rabona_state (id, data, updated_at) values (1, ${s.json(db as unknown as postgres.JSONValue)}, now())
      on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at`;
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
 */
const FLUSH_DELAY_MS = 300;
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
