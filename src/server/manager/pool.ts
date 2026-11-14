import "server-only";
import { fromRow, type Footballer, type PoolRow, type Pos } from "@/lib/manager";
import ROWS from "./players.json";

/**
 * The transfer market: about 2,200 footballers playing now in 16 leagues, built by scripts/manager-players.py from
 * Wikidata (position, club, country, born) and their fame (yearly English Wikipedia views and the number of
 * Wikipedias with an article). Rating 60–94 comes from fame within the position, minus a little for age 36+ (2, 4 or 6);
 * the price (4.0–15.0 million) from the rating. Rebuild with the script; teams holding a footballer who left the
 * market get a cheap stand-in at kick-off (src/server/manager/index.ts).
 */
export const POOL_ROWS = ROWS as PoolRow[];
export const POOL: Footballer[] = POOL_ROWS.map(fromRow);
const BY_ID = new Map(POOL.map((p) => [p.id, p]));
export const footballer = (id: string) => BY_ID.get(id);
export const byPos: Record<Pos, Footballer[]> = { GK: [], DEF: [], MID: [], FWD: [] };
for (const p of POOL) byPos[p.pos].push(p);
for (const l of Object.values(byPos)) l.sort((a, b) => b.rating - a.rating || a.price - b.price);
