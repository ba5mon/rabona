import "server-only";
import { addDays, dateKey } from "./daily";
import { completedDates, GameError, streakDates, streaks } from "./service";
import { mutate, read, type PlayerRec } from "./store";

/**
 * Restoring a streak a player lost through no fault of their own (for example an ad that redirected their tab
 * before they finished). An admin finds the player at /admin/streaks and credits the missed day(s): those dates go in
 * PlayerRec.streakCredits and count toward the streak only (service.ts streakDates), never as games, scores or
 * coins. Credits can be removed again.
 */

const MAX_CREDITS = 60;
const isDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

type Db = Parameters<typeof completedDates>[0] & { players: Record<string, PlayerRec> };

function summary(db: Db, p: PlayerRec) {
  const today = dateKey();
  const played = completedDates(db, p.id);
  const counted = streakDates(db, p.id);
  const st = streaks(counted, today);
  return {
    id: p.id, name: p.name, email: p.account?.email ?? null,
    currentStreak: st.current, longestStreak: st.longest,
    played: played.slice(-45).reverse(), // newest first
    credits: [...(p.streakCredits ?? [])].sort().reverse(),
    gaps: gapsSince(counted, today),
  };
}

/** Days missed (not played, not credited) since the first counted day of the last 30, newest first; today isn't a gap yet. */
function gapsSince(counted: string[], today: string): string[] {
  if (!counted.length) return [];
  const set = new Set(counted), out: string[] = [];
  const first = counted.find((d) => d >= addDays(today, -30)) ?? counted[counted.length - 1];
  for (let d = first; d < today; d = addDays(d, 1)) if (!set.has(d)) out.push(d);
  return out.reverse();
}

/** Players whose email or name contains the query (case-insensitive), at most 10. */
export async function findPlayers(q: unknown) {
  const s = String(q ?? "").trim().toLowerCase();
  if (s.length < 2) throw new GameError(400, "Type at least 2 letters of the player's name or email.");
  return read((db) => Object.values(db.players)
    .filter((p) => (p.account?.email ?? "").toLowerCase().includes(s) || p.name.toLowerCase().includes(s))
    .slice(0, 10)
    .map((p) => summary(db, p)));
}

/** Credit days to a player's streak ({ playerId, dates }), or remove credits ({ playerId, dates, remove: true }). */
export async function setStreakCredits(body: { playerId?: unknown; dates?: unknown; remove?: unknown }) {
  const id = String(body.playerId ?? "");
  const dates = Array.isArray(body.dates) ? body.dates : [];
  if (!dates.length || !dates.every(isDate)) throw new GameError(400, "Give the days as YYYY-MM-DD.");
  const today = dateKey();
  if (dates.some((d) => d > today)) throw new GameError(400, "You can't credit a day that hasn't happened yet.");
  return mutate((db) => {
    const p = db.players[id];
    if (!p) throw new GameError(404, "No such player.");
    const set = new Set(p.streakCredits ?? []);
    for (const d of dates) { if (body.remove) set.delete(d); else set.add(d); }
    if (set.size > MAX_CREDITS) throw new GameError(400, `A player can have at most ${MAX_CREDITS} credited days.`);
    if (set.size) p.streakCredits = [...set].sort(); else delete p.streakCredits;
    return summary(db, p);
  });
}
