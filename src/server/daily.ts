import "server-only";
import { QUESTIONS_PER_DAY, type Category } from "@/lib/shared";
import { COMPILED, type CompiledQuestion } from "./kb/matcher";

/**
 * Global reset: 00:00 UTC. Challenge #1 was 2026-01-01.
 * Every player, in every time zone, gets the same seven questions for a given UTC date.
 */
const EPOCH_MS = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

export function dateKey(ms = Date.now()): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidDateKey(s: string | null | undefined): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function dayIndex(date: string): number {
  return Math.floor((Date.parse(`${date}T00:00:00Z`) - EPOCH_MS) / DAY_MS);
}

export function challengeNumber(date: string): number {
  return dayIndex(date) + 1;
}

export function addDays(date: string, n: number): string {
  return dateKey(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS);
}

export function nextResetIso(ms = Date.now()): string {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
}

// ---- Deterministic PRNG (mulberry32 seeded by a string hash) ----
export function hashString(s: string): number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h ^ (h >>> 16)) >>> 0;
}

export function rng(seed: string): () => number {
  let a = hashString(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALL = [...COMPILED.values()].sort((a, b) => a.id.localeCompare(b.id));
const DAYS_PER_CYCLE = Math.floor(ALL.length / QUESTIONS_PER_DAY);
const cycleCache = new Map<number, CompiledQuestion[]>();

/**
 * Each cycle of DAYS_PER_CYCLE days uses every question at most once. Within a cycle, questions
 * are interleaved round-robin by category so a single day mixes topics. No question repeats
 * within a day, and none repeats until the next cycle.
 */
function cycleOrder(cycle: number): CompiledQuestion[] {
  const cached = cycleCache.get(cycle);
  if (cached) return cached;
  const rand = rng(`rabona-cycle-${cycle}`);
  const byCat = new Map<Category, CompiledQuestion[]>();
  for (const q of ALL) byCat.set(q.category, [...(byCat.get(q.category) ?? []), q]);
  const queues = shuffle([...byCat.values()].map((qs) => shuffle(qs, rand)), rand).sort((a, b) => b.length - a.length);
  const order: CompiledQuestion[] = [];
  while (queues.some((qu) => qu.length)) {
    for (const qu of queues) {
      const next = qu.shift();
      if (next) order.push(next);
    }
  }
  cycleCache.set(cycle, order);
  return order;
}

/** The deterministic rotation used to generate a day's challenge. Read days via challenges.ts. */
export function rotationFor(date: string): CompiledQuestion[] {
  const idx = dayIndex(date);
  const cycle = Math.floor(idx / DAYS_PER_CYCLE);
  const slot = ((idx % DAYS_PER_CYCLE) + DAYS_PER_CYCLE) % DAYS_PER_CYCLE;
  const day = cycleOrder(cycle).slice(slot * QUESTIONS_PER_DAY, slot * QUESTIONS_PER_DAY + QUESTIONS_PER_DAY);
  // Warm-up to hardest within the day; stable on ties.
  return [...day].sort((a, b) => a.difficulty - b.difficulty);
}
