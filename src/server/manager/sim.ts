import type { Footballer, Formation, MatchEvent, Tactic } from "@/lib/manager";
import { rng } from "../daily";

/**
 * The match engine. Each side's XI gives three numbers: attack (mostly forwards, some midfield), defence (defenders,
 * the goalkeeper counts most, some midfield) and control of the midfield. Expected goals come from your attack
 * against their defence, nudged by who controls midfield, home advantage and the two tactics; goals, minutes and
 * scorers are then drawn from a seeded random stream, so the same match always plays out the same way.
 */
export interface Side { formation: Formation; tactic: Tactic; players: Footballer[] }
export interface Result { hg: number; ag: number; events: MatchEvent[]; xg: [number, number] }

const BASE = 1.35, ATK0 = 107, DEF0 = 182.5, POW = 0.85, HOME = 1.07, AWAY = 0.96;

function lines(s: Side) {
  let atk = 0, def = 0, mid = 0;
  for (const p of s.players) {
    const r = Math.max(5, p.rating - 50);
    if (p.pos === "GK") def += r * 1.8;
    else if (p.pos === "DEF") { def += r; atk += r * 0.12; mid += r * 0.25; }
    else if (p.pos === "MID") { def += r * 0.35; atk += r * 0.45; mid += r; }
    else { def += r * 0.05; atk += r; mid += r * 0.25; }
  }
  return { atk, def, mid };
}

/** How the two tactics change your expected goals (`own`) and theirs (`opp`). */
function tactics(me: Tactic, them: Tactic): { own: number; opp: number } {
  let own = 1, opp = 1;
  if (me === "attack") { own *= 1.2; opp *= 1.15; }
  if (me === "defend") { own *= 0.8; opp *= 0.78; }
  if (me === "counter") { own *= them === "attack" ? 1.3 : 0.95; }
  if (me === "possession") { own *= them === "defend" ? 1.25 : 1.05; if (them === "counter") opp *= 1.2; }
  return { own, opp };
}

export function expectedGoals(home: Side, away: Side): [number, number] {
  const h = lines(home), a = lines(away);
  const th = tactics(home.tactic, away.tactic), ta = tactics(away.tactic, home.tactic);
  const midH = Math.pow(h.mid / Math.max(1, a.mid), 0.35);
  const xh = BASE * Math.pow(h.atk / ATK0, POW) / Math.pow(a.def / DEF0, POW) * midH * HOME * th.own * ta.opp;
  const xa = BASE * Math.pow(a.atk / ATK0, POW) / Math.pow(h.def / DEF0, POW) / midH * AWAY * ta.own * th.opp;
  return [Math.min(6, xh), Math.min(6, xa)];
}

function poisson(lambda: number, r: () => number): number {
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L && k < 12);
  return k - 1;
}

function pick(players: Footballer[], weight: (p: Footballer) => number, r: () => number, not?: string): Footballer {
  const list = players.filter((p) => p.id !== not);
  const w = list.map((p) => Math.max(0, weight(p)));
  let x = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((x -= w[i]) <= 0) return list[i];
  return list[list.length - 1];
}
const form = (p: Footballer) => Math.pow(Math.max(5, p.rating - 50) / 25, 1.5);
const SCORE = { GK: 0, DEF: 0.6, MID: 2.5, FWD: 6 }, ASSIST = { GK: 0.1, DEF: 1.5, MID: 4, FWD: 3 }, CARD = { GK: 0.2, DEF: 3, MID: 2.5, FWD: 1 };

export function playMatch(home: Side, away: Side, seed: string): Result {
  const r = rng(seed);
  const xg = expectedGoals(home, away);
  const sides = [home, away];
  const events: MatchEvent[] = [];
  const minute = () => 1 + Math.floor(r() * 90);
  const goals = [poisson(xg[0], r), poisson(xg[1], r)];
  for (const s of [0, 1] as const) {
    const ps = sides[s].players, keeper = sides[1 - s].players.find((p) => p.pos === "GK") ?? sides[1 - s].players[0];
    for (let g = 0; g < goals[s]; g++) {
      const scorer = pick(ps, (p) => SCORE[p.pos] * form(p), r);
      const assist = r() < 0.7 ? pick(ps, (p) => ASSIST[p.pos] * form(p), r, scorer.id) : null;
      events.push(assist ? [minute(), s, "goal", scorer.id, assist.id] : [minute(), s, "goal", scorer.id]);
    }
    const misses = poisson(xg[s] * 1.5 + 0.6, r);
    for (let c = 0; c < misses; c++) {
      const shooter = pick(ps, (p) => SCORE[p.pos] * form(p) + 0.3, r);
      events.push(r() < 0.5 ? [minute(), s, "chance", shooter.id] : [minute(), (1 - s) as 0 | 1, "save", keeper.id]);
    }
    const cards = poisson(1.3, r);
    for (let c = 0; c < cards; c++) events.push([minute(), s, "card", pick(ps, (p) => CARD[p.pos], r).id]);
  }
  events.sort((a, b) => a[0] - b[0]);
  return { hg: goals[0], ag: goals[1], events, xg: [Math.round(xg[0] * 100) / 100, Math.round(xg[1] * 100) / 100] };
}
