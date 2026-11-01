import "server-only";
import { promises as fs } from "fs";
import path from "path";

/**
 * Local persistence for the prototype: a single JSON file on the server.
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
  subscription?: Subscription;
  unlimited?: UnlimitedState;
}

export interface Subscription {
  status: string; // Stripe status: active, trialing, past_due, canceled, ...
  currentPeriodEnd: number; // ms
  cancelAtPeriodEnd: boolean;
  customerId: string | null;
  subscriptionId: string | null;
  test: boolean; // local no-charge test subscription
  paymentFailedAt?: number | null; // last failed renewal, cleared when an invoice is paid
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

interface DB {
  version: 1;
  players: Record<string, PlayerRec>;
  plays: Record<string, Record<string, PlayRec>>; // date -> playerId -> play
  accounts: Record<string, string>; // "provider:providerAccountId" -> playerId
  challenges: Record<string, ChallengeRec>; // UTC date -> the seven questions every player gets
  unlimitedAnswers: Record<string, Record<string, number>>; // questionId -> answer key -> count
}

export const DATA_FILE = process.env.RABONA_DATA_FILE ?? path.join(process.cwd(), ".data", "rabona.json");
const FILE = DATA_FILE;

/** True when data lives on an explicitly configured path (e.g. a Railway volume), not inside the app folder. */
export const PERSISTENT_STORAGE = !!process.env.RABONA_DATA_FILE;
if (process.env.NODE_ENV === "production" && !PERSISTENT_STORAGE) {
  console.warn(
    "[rabona] RABONA_DATA_FILE is not set. Data is being written inside the app folder and will be LOST on the next deploy. " +
      "Attach a volume and set RABONA_DATA_FILE (e.g. /data/rabona.json).",
  );
}

type G = { __rabonaDb?: DB; __rabonaQueue?: Promise<unknown> };
const g = globalThis as G;

async function load(): Promise<DB> {
  if (!g.__rabonaDb) {
    try {
      g.__rabonaDb = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
    } catch {
      g.__rabonaDb = { version: 1, players: {}, plays: {}, accounts: {}, unlimitedAnswers: {}, challenges: {} };
    }
  }
  // Fill collections added in later versions (also for a server whose data was loaded before an upgrade).
  g.__rabonaDb.accounts ??= {};
  g.__rabonaDb.unlimitedAnswers ??= {};
  g.__rabonaDb.challenges ??= {};
  return g.__rabonaDb;
}

async function persist(db: DB) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, FILE);
}

/** Serialise all mutations so concurrent requests can't interleave read-modify-write. */
export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await load();
    const out = await fn(db);
    await persist(db);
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
