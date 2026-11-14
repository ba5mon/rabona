/**
 * RABONA Manager: the rules shared by the server (src/server/manager/*) and the pages (src/app/manager/*).
 * Build an XI of real footballers under a budget, pick a formation and a tactic, and play one league match a day.
 */

export type Pos = "GK" | "DEF" | "MID" | "FWD";
export const POSITIONS: Pos[] = ["GK", "DEF", "MID", "FWD"];

/** A footballer in the market: [id, name, position, club, nation, rating 60–94, price in tenths of a million, born year]. */
export type PoolRow = [string, string, Pos, string, string, number, number, number];
export interface Footballer { id: string; name: string; pos: Pos; club: string; nation: string; rating: number; price: number; born: number }
export const fromRow = (r: PoolRow): Footballer => ({ id: r[0], name: r[1], pos: r[2], club: r[3], nation: r[4], rating: r[5], price: r[6] / 10, born: r[7] });

/** Formations: how many defenders, midfielders and forwards (plus the goalkeeper). */
export const FORMATIONS = {
  "4-4-2": [4, 4, 2], "4-3-3": [4, 3, 3], "4-2-3-1": [4, 5, 1], "3-5-2": [3, 5, 2], "3-4-3": [3, 4, 3], "5-3-2": [5, 3, 2], "5-4-1": [5, 4, 1],
} as const satisfies Record<string, readonly [number, number, number]>;
export type Formation = keyof typeof FORMATIONS;
export const isFormation = (f: unknown): f is Formation => typeof f === "string" && f in FORMATIONS;

/** The 11 slots of a formation in order: GK, then defenders, midfielders, forwards. */
export function slotsOf(f: Formation): Pos[] {
  const [d, m, a] = FORMATIONS[f];
  return ["GK", ...Array<Pos>(d).fill("DEF"), ...Array<Pos>(m).fill("MID"), ...Array<Pos>(a).fill("FWD")];
}

/**
 * Tactics. Attack: more chances both ways. Defend: fewer both ways. Counter: punishes an attacking side, a little
 * blunt otherwise. Possession: beats a side that sits deep, but a counter catches it out.
 */
export const TACTICS = ["balanced", "attack", "defend", "counter", "possession"] as const;
export type Tactic = (typeof TACTICS)[number];
export const isTactic = (t: unknown): t is Tactic => typeof t === "string" && (TACTICS as readonly string[]).includes(t);
export const TACTIC_LABEL: Record<Tactic, string> = { balanced: "Balanced", attack: "All-out attack", defend: "Park the bus", counter: "Counter-attack", possession: "Possession" };
export const TACTIC_LINE: Record<Tactic, string> = {
  balanced: "No surprises either way.",
  attack: "More goals for you, and against you.",
  defend: "Fewer goals at both ends.",
  counter: "Deadly against attacking sides.",
  possession: "Breaks down sides that sit deep, but open to counters.",
};

export const BUDGET = 100;          // millions, for the 11
export const MAX_PER_CLUB = 3;      // footballers from one real club
export const TRANSFERS_A_DAY = 3;   // changes to the XI between two kick-offs (once your first match is played)
export const KICKOFF_HOUR = 18;     // UTC, every day of a season
export const LEAGUE_SIZE = 20;
export const MATCHDAYS = LEAGUE_SIZE - 1;   // everyone plays everyone once
export const SEASON_DAYS = MATCHDAYS + 2;   // 19 matchdays, then two days of break (21 days: three weeks)
export const PROMOTED = 3, RELEGATED = 3;

/** Coins (earned, never bought): per match and for where you finish (×2 in the top division). */
export const MATCH_COINS = { win: 15, draw: 5, loss: 0 } as const;
export const FINISH_COINS = (pos: number) => (pos === 1 ? 400 : pos === 2 ? 200 : pos === 3 ? 120 : pos <= 6 ? 50 : 0);
export const PROMOTION_COINS = 100;

export const TEAM_NAME_MAX = 24;

/** Why a lineup can't be saved, or null when it's fine. `pool` looks a footballer up by id. */
export function lineupProblem(f: Formation, squad: (string | null)[], pool: (id: string) => Footballer | undefined): string | null {
  const slots = slotsOf(f);
  if (squad.length !== 11 || squad.some((id) => !id)) return "Pick a footballer for every position.";
  if (new Set(squad).size !== 11) return "The same footballer can't play twice.";
  const clubs: Record<string, number> = {};
  let cost = 0;
  for (let i = 0; i < 11; i++) {
    const p = pool(squad[i]!);
    if (!p) return "One of your footballers isn't in the market any more.";
    if (p.pos !== slots[i]) return "Every footballer has to play in their own position.";
    cost += p.price;
    if ((clubs[p.club] = (clubs[p.club] ?? 0) + 1) > MAX_PER_CLUB) return "No more than 3 footballers from the same club.";
  }
  if (cost > BUDGET + 1e-9) return "Your XI costs more than the budget.";
  return null;
}

/** What the pages get about a team on a table or a fixture. */
export interface TeamTag { slot: number; name: string; avatar: string; human: boolean; you?: boolean }
export interface TableRow { slot: number; name: string; avatar: string; human: boolean; you: boolean; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: ("W" | "D" | "L")[] }

/** A match's events for the replay: minute, side (0 home, 1 away), kind, footballer, and the assist for goals. */
export type MatchEvent = [number, 0 | 1, "goal" | "chance" | "save" | "card", string, string?];
