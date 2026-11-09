import "server-only";
import { arcadeOpen, SCORES_FROM } from "./arcade";
import { addDays, dateKey } from "./daily";
import { hasUnlimited } from "./access";
import { completedPlays, ensurePlayer, totalFor } from "./service";
import { mutate, read, type AwardKind, type AwardRec } from "./store";
import { lookFrom, type Look } from "@/lib/store-items";

/**
 * Nominees and trophies, like a football league's awards: Player of the Week (Monday to Sunday), Player of the
 * Month and Player of the Year (decided when 31 December ends), all in UTC.
 *
 * Nominee points = the daily game's rarity points + a Keepy-Uppy bonus for each day's finish in the arcade
 * (1st +50, 2nd +40, 3rd +30, 4th–10th +15, any ranked score +5). While the arcade is locked only answers count.
 *
 * A period is settled once it has ended: its winner is saved in db.awards (nothing is ever recomputed after that),
 * shown on their profile, and carries a badge next to their name on the tables until the next winner of that award.
 * Settling happens lazily on the next request after the period ends (settleAwards), so no scheduler is needed.
 */

/** The first periods that award a trophy (earlier weeks and months were played before the awards existed). */
const FIRST: Record<AwardKind, string> = { week: "2026-11-09", month: "2026-11", year: "2026" };

export const KEEPY_BONUS = (rank: number) => (rank === 1 ? 50 : rank === 2 ? 40 : rank === 3 ? 30 : rank <= 10 ? 15 : 5);

const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const lastDayOfMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** The period containing `date`: its key and its first and last day. */
export function periodOf(kind: AwardKind, date: string): { key: string; from: string; to: string } {
  if (kind === "week") { const from = mondayOf(date); return { key: from, from, to: addDays(from, 6) }; }
  if (kind === "month") { const key = date.slice(0, 7); return { key, from: `${key}-01`, to: lastDayOfMonth(key) }; }
  const key = date.slice(0, 4);
  return { key, from: `${key}-01-01`, to: `${key}-12-31` };
}

function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

type Db = Parameters<Parameters<typeof read>[0]>[0];
export interface NomineeTotal { points: number; daily: number; keepy: number; games: number }

/** Keepy-Uppy finishes of one day: player → rank (shared ranks for ties), ranked scores only. */
function keepyRanks(db: Db, day: string): Map<string, number> {
  const recs = Object.entries(db.arcade[day] ?? {})
    .filter(([pid, r]) => r.best > 0 && r.at >= SCORES_FROM && db.players[pid])
    .sort((a, b) => b[1].best - a[1].best);
  const out = new Map<string, number>();
  recs.forEach(([pid, r], i) => out.set(pid, i > 0 && recs[i - 1][1].best === r.best ? out.get(recs[i - 1][0])! : i + 1));
  return out;
}

/** Everyone's nominee points over these days. */
export function nomineeTotals(db: Db, dates: string[]): Map<string, NomineeTotal> {
  const out = new Map<string, NomineeTotal>();
  const get = (id: string) => { let t = out.get(id); if (!t) out.set(id, (t = { points: 0, daily: 0, keepy: 0, games: 0 })); return t; };
  const keepyCounts = arcadeOpen();
  for (const d of dates) {
    for (const p of completedPlays(db.plays[d])) {
      if (!db.players[p.playerId]) continue;
      const t = get(p.playerId), pts = totalFor(p);
      t.daily += pts; t.points += pts; t.games++;
    }
    if (!keepyCounts) continue;
    for (const [pid, rank] of keepyRanks(db, d)) { const t = get(pid), b = KEEPY_BONUS(rank); t.keepy += b; t.points += b; }
  }
  return out;
}

/** Highest points wins; ties go to fewer games played (more points per game), then to whoever joined first. */
function ranked(db: Db, totals: Map<string, NomineeTotal>) {
  return [...totals.entries()].filter(([, t]) => t.points > 0).sort((a, b) =>
    b[1].points - a[1].points || a[1].games - b[1].games || (db.players[a[0]].createdAt - db.players[b[0]].createdAt) || a[0].localeCompare(b[0]));
}

const SETTLE = globalThis as { __rabonaAwardsAt?: number; __rabonaAwardsRun?: Promise<AwardRec[]> };

/**
 * Decide every finished period that has no winner yet (from FIRST on). Cheap to call often: it runs at most once a
 * minute. Returns the awards it just made (the economy pays their coin prizes, see coins.ts).
 */
export function settleAwards(): Promise<AwardRec[]> {
  if (SETTLE.__rabonaAwardsRun) return SETTLE.__rabonaAwardsRun;
  if (Date.now() - (SETTLE.__rabonaAwardsAt ?? 0) < 60_000) return Promise.resolve([]);
  SETTLE.__rabonaAwardsAt = Date.now();
  SETTLE.__rabonaAwardsRun = (async () => {
    const today = dateKey();
    const due = await read((db) => {
      const todo: { kind: AwardKind; key: string; from: string; to: string }[] = [];
      for (const kind of ["week", "month", "year"] as AwardKind[]) {
        let p = periodOf(kind, kind === "week" ? FIRST.week : kind === "month" ? `${FIRST.month}-01` : `${FIRST.year}-01-01`);
        while (p.to < today) {
          if (!db.awards[kind][p.key]) todo.push({ kind, ...p });
          p = periodOf(kind, addDays(p.to, 1));
        }
      }
      return todo.map((t) => {
        const [win] = ranked(db, nomineeTotals(db, datesBetween(t.from, t.to)));
        return win ? { ...t, playerId: win[0], name: db.players[win[0]].name, points: win[1].points } : null;
      }).filter((x): x is NonNullable<typeof x> => !!x);
    });
    if (!due.length) return [];
    return mutate((db) => due.filter((a) => !db.awards[a.kind][a.key]).map((a) => {
      const rec: AwardRec = { ...a, settledAt: Date.now() };
      db.awards[a.kind][a.key] = rec;
      return rec;
    }));
  })().finally(() => { SETTLE.__rabonaAwardsRun = undefined; });
  return SETTLE.__rabonaAwardsRun;
}

/** The current holder of each award: the winner of the most recent settled period. */
export function holders(db: Db): Record<AwardKind, AwardRec | null> {
  const latest = (kind: AwardKind) => {
    const keys = Object.keys(db.awards[kind]).sort();
    return keys.length ? db.awards[kind][keys[keys.length - 1]] : null;
  };
  return { week: latest("week"), month: latest("month"), year: latest("year") };
}

/** Badges for the tables: player → the awards they currently hold. */
export function holderBadges(db: Db): Map<string, AwardKind[]> {
  const out = new Map<string, AwardKind[]>();
  for (const [kind, a] of Object.entries(holders(db)) as [AwardKind, AwardRec | null][]) {
    if (a) out.set(a.playerId, [...(out.get(a.playerId) ?? []), kind]);
  }
  return out;
}

/** A player's trophy cabinet: every award they've won, newest first. */
export function trophiesOf(db: Db, playerId: string): AwardRec[] {
  return (["year", "month", "week"] as AwardKind[])
    .flatMap((k) => Object.values(db.awards[k]).filter((a) => a.playerId === playerId))
    .sort((a, b) => b.to.localeCompare(a.to));
}

export interface NomineeRow {
  rank: number; playerId: string; name: string; avatar: string; vip: boolean; isYou: boolean;
  points: number; daily: number; keepy: number; games: number; holds: AwardKind[]; look: Look;
}

type Cached = { at: number; rows: Omit<NomineeRow, "isYou">[] };
const CACHE: Map<string, Cached> = ((globalThis as { __rabonaNominees?: Map<string, Cached> }).__rabonaNominees ??= new Map<string, Cached>());
const TTL = 60_000;

/** The race for this week's, month's or year's award: the table so far, the holder, and when it's decided. */
export async function nominees(playerId: string, kindIn: unknown) {
  const kind: AwardKind = kindIn === "month" || kindIn === "year" ? kindIn : "week";
  await ensurePlayer(playerId);
  await settleAwards();
  const today = dateKey();
  const period = periodOf(kind, today);
  const ck = `${kind}:${period.key}:${today}`;
  let hit = CACHE.get(ck);
  if (!hit || Date.now() - hit.at > TTL) {
    const rows: Omit<NomineeRow, "isYou">[] = await read((db) => {
      const badges = holderBadges(db);
      const list = ranked(db, nomineeTotals(db, datesBetween(period.from, today)));
      return list.map(([id, t], i) => {
        const p = db.players[id];
        const rank = i > 0 && list[i - 1][1].points === t.points ? -1 : i + 1;
        return { rank, playerId: id, name: p.name, avatar: p.avatar, vip: hasUnlimited(p), ...t, holds: badges.get(id) ?? [], look: lookFrom(p.equipped) };
      });
    });
    for (let i = 0; i < rows.length; i++) if (rows[i].rank === -1) rows[i].rank = rows[i - 1].rank;
    hit = { at: Date.now(), rows };
    CACHE.set(ck, hit);
  }
  const all: NomineeRow[] = hit.rows.map((r) => ({ ...r, isYou: r.playerId === playerId }));
  const holder = await read((db) => holders(db)[kind]);
  return {
    kind, key: period.key, from: period.from, to: period.to,
    decidesAt: `${addDays(period.to, 1)}T00:00:00.000Z`,
    decidesIn: Date.parse(`${addDays(period.to, 1)}T00:00:00.000Z`) - Date.now(), // server clock, for the countdown
    keepyCounts: arcadeOpen(),
    rows: all.slice(0, 100), you: all.find((r) => r.isYou) ?? null, players: all.length, holder,
  };
}
