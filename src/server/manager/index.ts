import "server-only";
import {
  BUDGET, FINISH_COINS, FORMATIONS, KICKOFF_HOUR, LEAGUE_SIZE, MATCHDAYS, MATCH_COINS, MAX_PER_CLUB, PROMOTED, PROMOTION_COINS,
  RELEGATED, SEASON_DAYS, TEAM_NAME_MAX, TRANSFERS_A_DAY, isFormation, isTactic, lineupProblem, slotsOf,
  type Footballer, type Formation, type MatchEvent, type Pos, type TableRow, type Tactic, type TeamTag,
} from "@/lib/manager";
import { addDays, dateKey, rng } from "../daily";
import { credit } from "../economy";
import { isAdmin } from "../http";
import { GameError, ensurePlayer } from "../service";
import { mutate, touchPlayDays, type ManagerLeagueRec, type ManagerTeamRec } from "../store";
import { botIdentity, botSide } from "./bots";
import { POOL_ROWS, byPos, footballer } from "./pool";
import { playMatch, type Side } from "./sim";

/**
 * RABONA Manager: build an XI of real footballers under a budget and play one league match a day.
 *
 * Seasons: 19 matchdays (everyone in a league of 20 plays everyone once), one a day at 18:00 UTC, then two days off:
 * three weeks a season, Monday to Sunday. Season 1 starts on MANAGER_START (a Monday, YYYY-MM-DD).
 * At the first matchday the season's leagues are formed: the top division (tier 1) holds 20 teams, each tier below
 * three times as many; teams go in order of the tier they earned (top 3 go up, bottom 3 down) and of where they
 * finished, so a small game fills the top tiers first. Computer teams fill each league to 20. Someone who finishes
 * their XI mid-season takes a computer team's place in the bottom tier from the next matchday.
 *
 * Everything that happens is decided here, lazily: every request first plays any matchday whose kick-off has passed
 * (`settle`), so the lineups used are the ones saved before kick-off. Matches are seeded, so they can't be replayed
 * for a better result. Coins: per match, and for the final position (paid once, recorded in db.payouts).
 *
 * Locked ("coming soon") for players until MANAGER_OPEN=on or MANAGER_OPEN_AT on Render; admins can always build a
 * team and play friendlies to test. Leagues only play while it's open.
 */

type Db = Parameters<Parameters<typeof mutate>[0]>[0];

const START = /^\d{4}-\d{2}-\d{2}$/.test(process.env.MANAGER_START ?? "") ? process.env.MANAGER_START! : "2026-11-23";
const OPEN_AT = Date.parse(process.env.MANAGER_OPEN_AT ?? "");
if (process.env.MANAGER_OPEN_AT && !Number.isFinite(OPEN_AT)) {
  console.warn(`[rabona] MANAGER_OPEN_AT "${process.env.MANAGER_OPEN_AT}" isn't a date-time (use e.g. 2026-11-23T00:00:00Z); ignored`);
}
export const managerOpen = (now = Date.now()) =>
  (process.env.MANAGER_OPEN ?? "").toLowerCase() === "on" || (Number.isFinite(OPEN_AT) && now >= OPEN_AT);

export interface ManagerAccess { open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null }
export async function managerAccess(): Promise<ManagerAccess> {
  const now = Date.now(), open = managerOpen(now), scheduled = !open && Number.isFinite(OPEN_AT);
  return { open, admin: await isAdmin(), opensAt: scheduled ? new Date(OPEN_AT).toISOString() : null, opensIn: scheduled ? OPEN_AT - now : null };
}
async function requireAccess(): Promise<ManagerAccess> {
  const a = await managerAccess();
  if (!a.open && !a.admin) throw new GameError(403, "RABONA Manager is coming soon.");
  return a;
}

// ---------------- the calendar ----------------
const DAY = 864e5;
/** Season 0 is before season 1 starts; `md` is the matchday (1–19) or null on the days off. */
export function calendar(date: string): { season: number; md: number | null } {
  const d = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${START}T00:00:00Z`)) / DAY);
  if (d < 0) return { season: 0, md: null };
  const day = d % SEASON_DAYS;
  return { season: Math.floor(d / SEASON_DAYS) + 1, md: day < MATCHDAYS ? day + 1 : null };
}
export const matchDate = (season: number, md: number) => addDays(START, (season - 1) * SEASON_DAYS + md - 1);
export const kickoff = (date: string) => Date.parse(`${date}T${String(KICKOFF_HOUR).padStart(2, "0")}:00:00Z`);

/** The next matchday still to be played at `now`: its season, number and date (null only far off). */
function nextMatch(now: number): { season: number; md: number; date: string } {
  let date = dateKey(now);
  for (let i = 0; i < SEASON_DAYS * 2 + 400; i++, date = addDays(date, 1)) {
    const c = calendar(date);
    if (c.season > 0 && c.md && kickoff(date) > now) return { season: c.season, md: c.md, date };
  }
  throw new Error("no next matchday");
}

/** Round-robin fixtures (circle method): matchday md's ten pairs [home slot, away slot]. */
const FIX: [number, number][][] = Array.from({ length: MATCHDAYS }, (_, r) => {
  const n = LEAGUE_SIZE, m = n - 1, out: [number, number][] = [];
  for (let i = 0; i < n / 2; i++) {
    const a = i === 0 ? m : (r + i) % m, b = (r - i + m) % m;
    out.push((i === 0 ? r % 2 : i % 2) ? [b, a] : [a, b]);
  }
  return out;
});
export const fixtures = (md: number) => FIX[md - 1];

// ---------------- teams and sides ----------------
const cheapest = (pos: Pos, taken: Set<string>) => [...byPos[pos]].reverse().find((p) => !taken.has(p.id))!;

/** A player's team as it plays: its saved XI; a footballer no longer in the market is replaced by a cheap stand-in. */
function teamSide(t: ManagerTeamRec): Side {
  const formation = (isFormation(t.formation) ? t.formation : "4-4-2") as Formation;
  const slots = slotsOf(formation), taken = new Set<string>();
  const players = slots.map((pos, i) => {
    const p = t.squad[i] ? footballer(t.squad[i]!) : undefined;
    const ok = p && p.pos === pos && !taken.has(p.id) ? p : cheapest(pos, taken);
    taken.add(ok.id);
    return ok;
  });
  return { formation, tactic: (isTactic(t.tactic) ? t.tactic : "balanced") as Tactic, players };
}
const complete = (t: ManagerTeamRec) =>
  isFormation(t.formation) && !lineupProblem(t.formation, t.squad, footballer);

function slotSide(db: Db, l: ManagerLeagueRec, i: number, md: number): Side {
  const s = l.slots[i];
  const t = s.pid && md >= s.since ? db.managerTeams[s.pid] : undefined;
  return t ? teamSide(t) : botSide(s.bot?.seed ?? `${l.id}:${i}`, l.tier);
}

function tag(db: Db, l: ManagerLeagueRec, i: number, md: number, you: string): TeamTag {
  const s = l.slots[i];
  const t = s.pid && md >= s.since ? db.managerTeams[s.pid] : undefined;
  if (t) return { slot: i, name: t.name, avatar: db.players[t.pid]?.avatar ?? "0-plain-10", human: true, you: t.pid === you };
  const b = s.bot ?? botIdentity(`${l.id}:${i}`);
  return { slot: i, name: b.name, avatar: b.avatar, human: false };
}

// ---------------- tables ----------------
export function table(db: Db, l: ManagerLeagueRec, you = ""): TableRow[] {
  const rows: TableRow[] = l.slots.map((_, i) => ({ ...tag(db, l, i, MATCHDAYS + 1, you), you: false, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }));
  rows.forEach((r, i) => { r.you = !!l.slots[i].pid && l.slots[i].pid === you; });
  for (let md = 1; md <= MATCHDAYS; md++) {
    const day = db.managerDays[matchDate(l.season, md)]?.[l.id];
    if (!day) continue;
    for (const [h, a, hg, ag] of day.matches) {
      for (const [s, f, g] of [[h, hg, ag], [a, ag, hg]] as const) {
        if (md < l.slots[s].since) continue; // a computer team's games before a player took the place over
        const r = rows[s];
        r.p++; r.gf += f; r.ga += g;
        if (f > g) { r.w++; r.pts += 3; r.form.push("W"); } else if (f === g) { r.d++; r.pts++; r.form.push("D"); } else { r.l++; r.form.push("L"); }
      }
    }
  }
  for (const r of rows) r.form = r.form.slice(-5);
  return rows.sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.name.localeCompare(b.name));
}

// ---------------- the season ----------------
const ACTIVE_MS = 28 * DAY; // a team whose manager hasn't looked in for four weeks sits the next season out

function newLeague(db: Db, season: number, tier: number, n: number, pids: string[], now: number): ManagerLeagueRec {
  const id = `s${season}-t${tier}-${n}`;
  const slots = Array.from({ length: LEAGUE_SIZE }, (_, i) =>
    i < pids.length ? { pid: pids[i], since: 1 } : { bot: botIdentity(`${id}:${i}`), since: 1 });
  // shuffle the slots so who meets whom when doesn't depend on the order teams came in
  const r = rng(`slots:${id}`);
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const l: ManagerLeagueRec = { id, season, tier, n, slots, createdAt: now };
  db.managerLeagues[id] = l;
  for (const pid of pids) db.managerTeams[pid].league = id;
  return l;
}

function formSeason(db: Db, season: number, now: number) {
  db.manager!.formed = season;
  const teams = Object.values(db.managerTeams).filter((t) => complete(t) && now - (t.seenAt ?? t.updatedAt) < ACTIVE_MS);
  for (const t of Object.values(db.managerTeams)) t.league = null;
  const last = (t: ManagerTeamRec) => t.history[t.history.length - 1];
  // by the tier earned, then the tier played in (teams staying up come before those promoted into it, so if there
  // isn't room for every promoted team the lowest-placed wait), then the final position, then who joined first
  teams.sort((a, b) => (a.nextTier ?? 99) - (b.nextTier ?? 99) || (last(a)?.tier ?? 99) - (last(b)?.tier ?? 99) ||
    (last(a)?.pos ?? 99) - (last(b)?.pos ?? 99) || a.createdAt - b.createdAt);
  let i = 0;
  for (let tier = 1, cap = LEAGUE_SIZE; i < teams.length; tier++, cap *= 3) {
    const group = teams.slice(i, i + cap);
    i += cap;
    const L = Math.ceil(group.length / LEAGUE_SIZE), split: string[][] = Array.from({ length: L }, () => []);
    group.forEach((t, j) => { const row = Math.floor(j / L), k = row % 2 ? L - 1 - (j % L) : j % L; split[k].push(t.pid); });
    split.forEach((pids, n) => newLeague(db, season, tier, n + 1, pids, now));
  }
  for (const t of teams) delete t.nextTier;
}

/** A finished XI mid-season takes a computer team's place in the bottom tier from the next matchday. */
export function joinSeason(db: Db, t: ManagerTeamRec, now: number) {
  const st = db.manager;
  if (!st || !managerOpen(now)) return;
  const next = nextMatch(now);
  if (st.formed !== next.season || st.ended >= next.season) return; // the season forms with everyone at its first matchday
  if (t.league && db.managerLeagues[t.league]?.season === next.season) return;
  const leagues = Object.values(db.managerLeagues).filter((l) => l.season === next.season);
  const bots = (l: ManagerLeagueRec) => l.slots.filter((s) => !s.pid).length;
  const open = leagues.filter((l) => bots(l) > 0).sort((a, b) => b.tier - a.tier || bots(b) - bots(a) || a.n - b.n)[0];
  if (open) {
    const i = open.slots.findIndex((s) => !s.pid);
    open.slots[i] = { pid: t.pid, since: next.md };
    t.league = open.id;
    return;
  }
  const tier = Math.max(1, ...leagues.map((l) => l.tier));
  const n = 1 + Math.max(0, ...leagues.filter((l) => l.tier === tier).map((l) => l.n));
  const l = newLeague(db, next.season, tier, n, [t.pid], now);
  l.slots.forEach((s) => { if (s.pid) s.since = next.md; });
}

function playDay(db: Db, season: number, md: number, date: string, now: number) {
  for (const l of Object.values(db.managerLeagues)) {
    if (l.season !== season || db.managerDays[date]?.[l.id]) continue;
    const sides = l.slots.map((_, i) => slotSide(db, l, i, md));
    const matches = fixtures(md).map(([h, a], k) => {
      const r = playMatch(sides[h], sides[a], `${l.id}:${md}:${k}`);
      return [h, a, r.hg, r.ag, r.events] as [number, number, number, number, MatchEvent[]];
    });
    const lineups: Record<number, string[]> = {};
    sides.forEach((s, i) => { lineups[i] = [s.formation, s.tactic, ...s.players.map((p) => p.id)]; });
    (db.managerDays[date] ??= {})[l.id] = { md, at: now, matches, lineups };
    for (const [h, a, hg, ag] of matches) {
      for (const [s, f, g, o] of [[h, hg, ag, a], [a, ag, hg, h]] as const) {
        const slot = l.slots[s];
        const t = slot.pid && md >= slot.since ? db.managerTeams[slot.pid] : undefined;
        if (!t) continue;
        t.locked = teamSide(t).players.map((p) => p.id); t.lockedOn = date;
        const p = db.players[t.pid], opp = tag(db, l, o, md, "").name;
        const res = f > g ? "win" : f === g ? "draw" : "loss";
        if (p && MATCH_COINS[res]) credit(p, MATCH_COINS[res], `Manager: ${res === "win" ? "won" : "drew"} ${f}-${g} v ${opp}`);
      }
    }
  }
  touchPlayDays([date]);
}

function endSeason(db: Db, season: number) {
  db.manager!.ended = season;
  for (const l of Object.values(db.managerLeagues)) {
    if (l.season !== season) continue;
    table(db, l).forEach((r, i) => {
      const pid = l.slots[r.slot].pid, t = pid ? db.managerTeams[pid] : undefined;
      if (!t || t.league !== l.id) return;
      const pos = i + 1, up = pos <= PROMOTED && l.tier > 1, down = pos > LEAGUE_SIZE - RELEGATED;
      t.history.push({ season, tier: l.tier, pos, league: l.id });
      t.nextTier = up ? l.tier - 1 : down ? l.tier + 1 : l.tier;
      const key = `manager:${l.id}:${t.pid}`, p = db.players[t.pid];
      if (db.payouts[key] || !p) return;
      const coins = FINISH_COINS(pos) * (l.tier === 1 ? 2 : 1) + (up ? PROMOTION_COINS : 0);
      if (coins) credit(p, coins, `Manager: finished ${pos}${pos === 1 ? "st" : pos === 2 ? "nd" : pos === 3 ? "rd" : "th"} in season ${season}${up ? ", promoted" : ""}`);
      db.payouts[key] = Date.now();
    });
  }
}

/** Plays every matchday whose kick-off has passed (only while the game is open). Cheap when there's nothing to do. */
export function settle(db: Db, now = Date.now()) {
  if (!managerOpen(now)) return;
  const st = (db.manager ??= { settled: null, formed: 0, ended: 0 });
  const today = dateKey(now), last = now >= kickoff(today) ? today : addDays(today, -1);
  for (let d = st.settled ? addDays(st.settled, 1) : last; d <= last; d = addDays(d, 1)) {
    const c = calendar(d);
    if (c.season > 0 && c.md) {
      if (c.season > st.formed) formSeason(db, c.season, now);
      playDay(db, c.season, c.md, d, now);
      if (c.md === MATCHDAYS && st.ended < c.season) endSeason(db, c.season);
    }
    st.settled = d;
  }
}

// ---------------- what the pages get ----------------
export interface TeamPayload {
  name: string; formation: Formation; tactic: Tactic; squad: (string | null)[]; complete: boolean;
  history: ManagerTeamRec["history"]; transfersLeft: number | null; playing: boolean;
  /** The XI at the last kick-off while transfers are limited (new names count against the day's 3), else null. */
  locked: string[] | null; avatar: string;
}
export interface FixturePayload { md: number; date: string; at: number; home: TeamTag; away: TeamTag; score: [number, number] | null; index: number }
export interface MePayload {
  access: ManagerAccess; now: number; start: string;
  phase: "preseason" | "season" | "break"; season: number; next: { season: number; md: number; date: string; at: number };
  team: TeamPayload | null;
  league: { id: string; tier: number; n: number; season: number; table: TableRow[]; next: FixturePayload | null; last: FixturePayload | null } | null;
}

function transfersLeft(db: Db, t: ManagerTeamRec): number | null {
  const l = t.league ? db.managerLeagues[t.league] : undefined;
  if (!t.locked || !l || l.season !== db.manager?.formed || (db.manager?.ended ?? 0) >= l.season) return null; // free changes
  const now = t.squad.filter((id) => id && !t.locked!.includes(id)).length;
  return Math.max(0, TRANSFERS_A_DAY - now);
}

function teamPayload(db: Db, t: ManagerTeamRec): TeamPayload {
  const l = t.league ? db.managerLeagues[t.league] : undefined;
  return {
    name: t.name, formation: (isFormation(t.formation) ? t.formation : "4-4-2") as Formation, tactic: (isTactic(t.tactic) ? t.tactic : "balanced") as Tactic,
    squad: t.squad, complete: complete(t), history: t.history, transfersLeft: transfersLeft(db, t),
    playing: !!l && l.season === db.manager?.formed && (db.manager?.ended ?? 0) < l.season,
    locked: transfersLeft(db, t) == null ? null : t.locked, avatar: db.players[t.pid]?.avatar ?? "0-plain-10",
  };
}

function slotOf(l: ManagerLeagueRec, pid: string) { return l.slots.findIndex((s) => s.pid === pid); }

function fixtureFor(db: Db, l: ManagerLeagueRec, md: number, slot: number, you: string): FixturePayload | null {
  const index = fixtures(md).findIndex(([h, a]) => h === slot || a === slot);
  if (index < 0) return null;
  const [h, a] = fixtures(md)[index], date = matchDate(l.season, md);
  const m = db.managerDays[date]?.[l.id]?.matches[index];
  return { md, date, at: kickoff(date), home: tag(db, l, h, md, you), away: tag(db, l, a, md, you), score: m ? [m[2], m[3]] : null, index };
}

export async function managerMe(pid: string): Promise<MePayload> {
  const access = await managerAccess();
  return mutate((db) => {
    const now = Date.now();
    settle(db, now);
    const t = db.managerTeams[pid];
    if (t) t.seenAt = now;
    const next = nextMatch(now), c = calendar(dateKey(now));
    const phase = c.season === 0 ? "preseason" : c.md ? "season" : "break";
    let league: MePayload["league"] = null;
    const l = t?.league ? db.managerLeagues[t.league] : undefined;
    if (t && l) {
      const slot = slotOf(l, pid);
      const played = Array.from({ length: MATCHDAYS }, (_, i) => i + 1).filter((md) => db.managerDays[matchDate(l.season, md)]?.[l.id] && md >= l.slots[slot].since);
      const lastMd = played[played.length - 1];
      const upcoming = l.season === next.season ? next.md : null;
      league = {
        id: l.id, tier: l.tier, n: l.n, season: l.season, table: table(db, l, pid),
        next: upcoming ? fixtureFor(db, l, upcoming, slot, pid) : null,
        last: lastMd ? fixtureFor(db, l, lastMd, slot, pid) : null,
      };
    }
    return { access, now, start: START, phase, season: c.season, next: { ...next, at: kickoff(next.date) }, team: t ? teamPayload(db, t) : null, league };
  });
}

export interface LeaguePayload { id: string; season: number; tier: number; n: number; md: number; table: TableRow[]; fixtures: FixturePayload[]; mine: boolean }
export async function managerLeague(pid: string, id: string | null, mdIn: string | null): Promise<LeaguePayload> {
  await requireAccess();
  return mutate((db) => {
    settle(db);
    const l = id ? db.managerLeagues[id] : undefined;
    if (!l) throw new GameError(404, "No such league.");
    const next = nextMatch(Date.now());
    let md = Number(mdIn);
    if (!Number.isInteger(md) || md < 1 || md > MATCHDAYS) {
      // default: the latest matchday played, or the next one to play
      md = 1;
      for (let m = 1; m <= MATCHDAYS; m++) if (db.managerDays[matchDate(l.season, m)]?.[l.id]) md = m;
      if (l.season === next.season && !db.managerDays[matchDate(l.season, md)]?.[l.id]) md = next.md;
    }
    const date = matchDate(l.season, md), day = db.managerDays[date]?.[l.id];
    const list = fixtures(md).map(([h, a], index) => {
      const m = day?.matches[index];
      return { md, date, at: kickoff(date), home: tag(db, l, h, md, pid), away: tag(db, l, a, md, pid), score: m ? [m[2], m[3]] as [number, number] : null, index };
    });
    return { id: l.id, season: l.season, tier: l.tier, n: l.n, md, table: table(db, l, pid), fixtures: list, mine: slotOf(l, pid) >= 0 };
  });
}

export interface MatchPayload {
  home: TeamTag; away: TeamTag; score: [number, number]; md: number; date: string; league: { id: string; tier: number; n: number };
  lineups: [{ formation: string; tactic: string; players: string[] }, { formation: string; tactic: string; players: string[] }];
  events: MatchEvent[]; names: Record<string, { name: string; pos: Pos }>; friendly?: boolean;
}
const names = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { name: footballer(id)?.name ?? "?", pos: footballer(id)?.pos ?? "MID" }]));

export async function managerMatch(pid: string, id: string | null, md: number, index: number): Promise<MatchPayload> {
  await requireAccess();
  return mutate((db) => {
    settle(db);
    const l = id ? db.managerLeagues[id] : undefined;
    const date = l && md >= 1 && md <= MATCHDAYS ? matchDate(l.season, md) : "";
    const m = l ? db.managerDays[date]?.[l.id]?.matches[index] : undefined;
    if (!l || !m) throw new GameError(404, "That match hasn't been played yet.");
    const day = db.managerDays[date][l.id], [h, a, hg, ag, ev] = m;
    const lu = (s: number) => { const x = day.lineups[s] ?? []; return { formation: x[0] ?? "", tactic: x[1] ?? "", players: x.slice(2) }; };
    const L: MatchPayload["lineups"] = [lu(h), lu(a)];
    return {
      home: tag(db, l, h, md, pid), away: tag(db, l, a, md, pid), score: [hg, ag], md, date, league: { id: l.id, tier: l.tier, n: l.n },
      lineups: L, events: ev as MatchEvent[], names: names([...L[0].players, ...L[1].players]),
    };
  });
}

// ---------------- changes ----------------
const NAME_RE = new RegExp(`^[\\p{L}\\p{N}][\\p{L}\\p{N} .'&-]{1,${TEAM_NAME_MAX - 1}}$`, "u");

export async function createTeam(pid: string, nameIn: unknown) {
  await requireAccess();
  await ensurePlayer(pid);
  const name = String(nameIn ?? "").trim().replace(/\s+/g, " ");
  if (!NAME_RE.test(name)) throw new GameError(400, "Team names are 2–24 letters, numbers, spaces, dots, dashes or apostrophes.");
  return mutate((db) => {
    if (db.managerTeams[pid]) throw new GameError(400, "You already have a team.");
    const now = Date.now();
    db.managerTeams[pid] = { pid, name, formation: "4-4-2", tactic: "balanced", squad: Array(11).fill(null), createdAt: now, updatedAt: now, seenAt: now, locked: null, lockedOn: null, league: null, history: [] };
    return { ok: true };
  });
}

/** Saves the name, formation, tactic and XI. Drafts can be saved until the team plays; then it must be a full, legal XI. */
export async function saveTeam(pid: string, body: { name?: unknown; formation?: unknown; tactic?: unknown; squad?: unknown }) {
  await requireAccess();
  return mutate((db) => {
    const now = Date.now();
    settle(db, now);
    const t = db.managerTeams[pid];
    if (!t) throw new GameError(404, "Create your team first.");
    const formation = body.formation ?? t.formation, tactic = body.tactic ?? t.tactic;
    if (!isFormation(formation)) throw new GameError(400, "Unknown formation.");
    if (!isTactic(tactic)) throw new GameError(400, "Unknown tactic.");
    const squad = body.squad === undefined ? t.squad : body.squad;
    if (!Array.isArray(squad) || squad.length !== 11 || squad.some((x) => x !== null && typeof x !== "string")) throw new GameError(400, "Unknown lineup.");
    const ids = squad as (string | null)[];
    const slots = slotsOf(formation);
    const clubs: Record<string, number> = {};
    let cost = 0;
    for (let i = 0; i < 11; i++) {
      if (!ids[i]) continue;
      const p = footballer(ids[i]!);
      if (!p) throw new GameError(400, "One of your footballers isn't in the market any more.");
      if (p.pos !== slots[i]) throw new GameError(400, "Every footballer has to play in their own position.");
      if ((clubs[p.club] = (clubs[p.club] ?? 0) + 1) > MAX_PER_CLUB) throw new GameError(400, "No more than 3 footballers from the same club.");
      cost += p.price;
    }
    if (new Set(ids.filter(Boolean)).size !== ids.filter(Boolean).length) throw new GameError(400, "The same footballer can't play twice.");
    if (cost > BUDGET + 1e-9) throw new GameError(400, "Your XI costs more than the budget.");
    const full = !lineupProblem(formation, ids, footballer);
    const playing = teamPayload(db, t).playing;
    if (playing && !full) throw new GameError(400, "Your team is in a league: it needs a full XI.");
    if (t.locked && playing) {
      const changes = ids.filter((id) => id && !t.locked!.includes(id)).length;
      if (changes > TRANSFERS_A_DAY) throw new GameError(400, "You can bring in up to 3 new footballers a day (it resets at kick-off).");
    }
    if (body.name !== undefined) {
      const name = String(body.name).trim().replace(/\s+/g, " ");
      if (!NAME_RE.test(name)) throw new GameError(400, "Team names are 2–24 letters, numbers, spaces, dots, dashes or apostrophes.");
      t.name = name;
    }
    Object.assign(t, { formation, tactic, squad: ids, updatedAt: now, seenAt: now });
    if (full) joinSeason(db, t, now);
    return teamPayload(db, t);
  });
}

/** A friendly against a computer team (not saved, no coins): try a lineup out, any time. */
export async function friendly(pid: string): Promise<MatchPayload> {
  await requireAccess();
  return mutate((db) => {
    const t = db.managerTeams[pid];
    if (!t || !complete(t)) throw new GameError(400, "Finish your XI first.");
    const seed = `friendly:${pid}:${Date.now()}`, r = rng(seed);
    const tier = 1 + Math.floor(r() * 3), bot = botIdentity(seed), home = teamSide(t), away = botSide(seed, tier);
    const res = playMatch(home, away, seed);
    const ids = (s: Side) => s.players.map((p: Footballer) => p.id);
    return {
      home: { slot: 0, name: t.name, avatar: db.players[pid]?.avatar ?? "0-plain-10", human: true, you: true },
      away: { slot: 1, name: bot.name, avatar: bot.avatar, human: false }, score: [res.hg, res.ag], md: 0, date: dateKey(), league: { id: "", tier, n: 0 },
      lineups: [{ formation: home.formation, tactic: home.tactic, players: ids(home) }, { formation: away.formation, tactic: away.tactic, players: ids(away) }],
      events: res.events, names: names([...ids(home), ...ids(away)]), friendly: true,
    };
  });
}

/** The transfer market for the squad page (the same for everyone; the page caches it). */
export const market = () => ({ rows: POOL_ROWS, budget: BUDGET, maxPerClub: MAX_PER_CLUB, formations: Object.keys(FORMATIONS) });
