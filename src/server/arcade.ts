import "server-only";
import { isActive } from "./access";
import { addDays, dateKey } from "./daily";
import { isAdmin } from "./http";
import { GameError, ensurePlayer } from "./service";
import { mutate, read } from "./store";
import { replayKeepy, validTaps } from "@/lib/keepy";
import { holderBadges } from "./awards";
import { syncAfterPlay } from "./economy";
import type { AwardKind } from "./store";
import { lookFrom, type Look } from "@/lib/store-items";

/**
 * Keepy-Uppy (the free arcade mode): runs are submitted as their taps and replayed here with the same game code
 * (src/lib/keepy.ts), so the score is worked out on the server and can't be faked. Each player keeps their best per
 * day; the tables are Today and All-time (a player's best day).
 */
/**
 * Locked ("coming soon") for players until it opens; admins can always play it to test. It opens with ARCADE_OPEN=on
 * (right away), or by itself at ARCADE_OPEN_AT (an ISO date-time, e.g. 2026-11-14T18:00:00Z), with a countdown on the
 * site until then. Neither set: locked, no date.
 */
export const ARCADE_OPEN = (process.env.ARCADE_OPEN ?? "").toLowerCase() === "on";
const OPEN_AT = Date.parse(process.env.ARCADE_OPEN_AT ?? "");
if (process.env.ARCADE_OPEN_AT && !Number.isFinite(OPEN_AT)) {
  console.warn(`[rabona] ARCADE_OPEN_AT "${process.env.ARCADE_OPEN_AT}" isn't a date-time (use e.g. 2026-11-14T18:00:00Z); ignored`);
}
/**
 * Scores count from the opening moment: runs from before ARCADE_OPEN_AT (admins' tests) don't show in the tables,
 * and a player's first run after it starts their record for that day afresh. Nothing is deleted. Without a date
 * (ARCADE_OPEN=on only), every score counts.
 */
export const SCORES_FROM = Number.isFinite(OPEN_AT) ? OPEN_AT : 0;
export function arcadeOpen(now = Date.now()): boolean {
  return ARCADE_OPEN || (Number.isFinite(OPEN_AT) && now >= OPEN_AT);
}
/**
 * Who may play, and when it opens if it hasn't. `opensIn` is milliseconds from now by the server's clock, so the
 * site's countdowns don't depend on the visitor's clock being right.
 */
export async function arcadeAccess(): Promise<{ open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null }> {
  const admin = await isAdmin(), now = Date.now(), open = arcadeOpen(now);
  const scheduled = !open && Number.isFinite(OPEN_AT);
  return { open, admin, opensAt: scheduled ? new Date(OPEN_AT).toISOString() : null, opensIn: scheduled ? OPEN_AT - now : null };
}
async function requireArcade() {
  if (arcadeOpen() || (await isAdmin())) return;
  throw new GameError(403, "Keepy-Uppy is coming soon.");
}

const RESET_GRACE_MS = 10 * 60_000; // a run started just before midnight UTC may finish just after it
const MIN_GAP_MS = 2500;
const lastRun = new Map<string, number>();

export interface KeepyRow { rank: number; playerId: string; name: string; avatar: string; score: number; touches: number; vip: boolean; isYou: boolean; holds?: AwardKind[]; look?: Look }

/** Inhumanly precise long runs (dead-centre on 95%+ of 80+ touches: a script, not a thumb) are kept but not ranked. */
const suspicious = (touches: number, perfects: number) => touches >= 80 && perfects / touches > 0.95;

export async function submitKeepy(playerId: string, body: { day?: unknown; taps?: unknown }) {
  await requireArcade();
  const now = Date.now();
  if (now - (lastRun.get(playerId) ?? 0) < MIN_GAP_MS) throw new GameError(429, "Easy there! One run at a time.");
  lastRun.set(playerId, now);
  const today = dateKey(now);
  const day = body.day === today ? today : body.day === addDays(today, -1) && now - Date.parse(`${today}T00:00:00Z`) < RESET_GRACE_MS ? body.day : null;
  if (!day) throw new GameError(400, "That run belongs to another day. Start a new one!");
  if (!validTaps(body.taps)) throw new GameError(400, "That run couldn't be read.");
  const r = replayKeepy(day, body.taps);
  if (!r.finished) throw new GameError(400, "That run isn't finished.");
  await ensurePlayer(playerId);
  const flagged = suspicious(r.touches, r.perfects);
  const rec = await mutate((db) => {
    const dayRecs = (db.arcade[day] ??= {});
    const cur = (dayRecs[playerId] ??= { best: 0, touches: 0, at: now, runs: 0 });
    // a best from before the opening (a test run) doesn't stand in the way of real scores
    if (cur.at < SCORES_FROM && now >= SCORES_FROM) { cur.best = 0; cur.touches = 0; cur.at = now; delete cur.flagged; }
    cur.runs++;
    if (flagged) cur.flagged = (cur.flagged ?? 0) + 1;
    const newBest = !flagged && r.score > cur.best;
    if (newBest) { cur.best = r.score; cur.touches = r.touches; cur.at = now; }
    return { best: cur.best, newBest };
  });
  BOARD.clear();
  await syncAfterPlay(playerId).catch((e) => console.error("[rabona] coins after a Keepy-Uppy run:", e));
  const board = await keepyBoard(playerId, "daily");
  return { day, score: r.score, touches: r.touches, perfects: r.perfects, best: rec.best, newBest: rec.newBest, ranked: !flagged, rank: board.you?.rank ?? null, players: board.players };
}

const BOARD_TTL = 20_000;
const BOARD = ((globalThis as { __rabonaKeepyBoards?: Map<string, { at: number; rows: Omit<KeepyRow, "rank" | "isYou">[] }> }).__rabonaKeepyBoards ??= new Map());

/** Today's table, or All-time (each player's best day). Top 100, plus where you stand. */
export async function keepyBoard(playerId: string, period: unknown) {
  await requireArcade();
  const p = period === "alltime" ? "alltime" : "daily";
  const today = dateKey();
  const key = `${p}:${today}`;
  let hit: { at: number; rows: Omit<KeepyRow, "rank" | "isYou">[] } | undefined = BOARD.get(key);
  if (!hit || Date.now() - hit.at > BOARD_TTL) {
    const rows = await read((db) => {
      const badges = holderBadges(db);
      const best = new Map<string, { score: number; touches: number }>();
      const days = p === "daily" ? [today] : Object.keys(db.arcade);
      for (const d of days) for (const [pid, rec] of Object.entries(db.arcade[d] ?? {})) {
        if (rec.best <= 0 || rec.at < SCORES_FROM) continue; // nothing from before the opening
        const cur = best.get(pid);
        if (!cur || rec.best > cur.score) best.set(pid, { score: rec.best, touches: rec.touches });
      }
      return [...best.entries()].filter(([pid]) => db.players[pid]).map(([pid, v]) => {
        const pl = db.players[pid];
        return { playerId: pid, name: pl.name, avatar: pl.avatar, score: v.score, touches: v.touches, vip: isActive(pl.subscription) || !!pl.lifetime, holds: badges.get(pid) ?? [], look: lookFrom(pl.equipped) };
      }).sort((a, b) => b.score - a.score || a.touches - b.touches);
    });
    hit = { at: Date.now(), rows };
    BOARD.set(key, hit);
  }
  const ranked: KeepyRow[] = hit.rows.map((r, i, all) => ({ ...r, rank: i > 0 && all[i - 1].score === r.score ? -1 : i + 1, isYou: r.playerId === playerId }));
  for (let i = 0; i < ranked.length; i++) if (ranked[i].rank === -1) ranked[i].rank = ranked[i - 1].rank;
  return { period: p, rows: ranked.slice(0, 100), you: ranked.find((r) => r.isYou) ?? null, players: ranked.length, day: today };
}
