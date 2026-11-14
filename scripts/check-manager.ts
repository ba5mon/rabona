// Run: npm run check:manager — RABONA Manager plays out two seasons on a throwaway data file (no database): the
// fixtures are a fair round robin, the leagues form by tier, every matchday is played once and paid once, a team
// that joins mid-season takes a computer team's place, transfers are limited once you've played, promotion and
// relegation move teams for season 2, and the match engine gives sensible scores.
import "./shim-next";
process.env.RABONA_OFFLINE = "1";
import { mkdtempSync } from "fs"; import { tmpdir } from "os"; import path from "path";
process.env.RABONA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "rabona-")), "db.json");
process.env.MANAGER_OPEN = "on";
const DAY = 864e5;
const startDay = new Date(Date.now() + DAY).toISOString().slice(0, 10); // season 1 starts tomorrow
process.env.MANAGER_START = startDay;

let failures = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };

async function main() {
  const M = await import("../src/server/manager");
  const { POOL, byPos } = await import("../src/server/manager/pool");
  const { playMatch } = await import("../src/server/manager/sim");
  const { botSide } = await import("../src/server/manager/bots");
  const { slotsOf, lineupProblem, BUDGET, MATCHDAYS, LEAGUE_SIZE } = await import("../src/lib/manager");
  const { mutate, read } = await import("../src/server/store");
  const { rng } = await import("../src/server/daily");
  const { ensurePlayer } = await import("../src/server/service");
  const byId = new Map(POOL.map((p) => [p.id, p]));

  // ---- fixtures ----
  const met = new Set<string>(), home = new Array(LEAGUE_SIZE).fill(0);
  let fair = true;
  for (let md = 1; md <= MATCHDAYS; md++) {
    const seen = new Set<number>();
    for (const [h, a] of M.fixtures(md)) { seen.add(h); seen.add(a); met.add([h, a].sort((x, y) => x - y).join("-")); home[h]++; }
    if (seen.size !== LEAGUE_SIZE) fair = false;
  }
  check(fair && met.size === (LEAGUE_SIZE * (LEAGUE_SIZE - 1)) / 2, "fixtures: everyone plays once a matchday and meets everyone once");
  check(home.every((n) => n === 9 || n === 10), `fixtures: 9 or 10 home games each (${[...new Set(home)].join("/")})`);

  // ---- a random legal XI ----
  const r = rng("check");
  function randomXI(formation: "4-4-2" | "4-3-3" | "3-5-2") {
    for (;;) {
      const clubs: Record<string, number> = {}, squad: string[] = [];
      let left = BUDGET;
      const slots = slotsOf(formation);
      for (let i = 0; i < 11; i++) {
        const room = left - 4 * (10 - i);
        const opts = byPos[slots[i]].filter((p) => p.price <= room && !squad.includes(p.id) && (clubs[p.club] ?? 0) < 3);
        const p = opts[Math.floor(r() * Math.min(opts.length, 120))];
        if (!p) break;
        squad.push(p.id); left -= p.price; clubs[p.club] = (clubs[p.club] ?? 0) + 1;
      }
      if (squad.length === 11 && !lineupProblem(formation, squad, (id) => byId.get(id))) return squad;
    }
  }
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const N = 45;
  for (let i = 0; i < N; i++) {
    await ensurePlayer(id(i));
    await M.createTeam(id(i), `Check Team ${i}`);
    const f = (["4-4-2", "4-3-3", "3-5-2"] as const)[i % 3];
    await M.saveTeam(id(i), { formation: f, tactic: "balanced", squad: randomXI(f) });
  }
  check((await read((db) => Object.values(db.managerTeams).filter((t) => t.league).length)) === 0, "before the season: teams wait for the first matchday");

  // ---- season 1 ----
  const at = (d: number, h = 19) => Date.parse(`${startDay}T00:00:00Z`) + d * DAY + h * 3600e3;
  const play = (d: number) => mutate((db) => { for (const t of Object.values(db.managerTeams)) t.seenAt = at(d); M.settle(db, at(d)); });
  for (let d = 0; d < 5; d++) await play(d);
  const leagues1 = await read((db) => Object.values(db.managerLeagues).filter((l) => l.season === 1).map((l) => ({ id: l.id, tier: l.tier, humans: l.slots.filter((s) => s.pid).length })));
  check(leagues1.length === 3 && leagues1.filter((l) => l.tier === 1).length === 1, `season 1: 1 top league and 2 below (${leagues1.map((l) => `${l.id}:${l.humans}`).join(", ")})`);
  check(leagues1.find((l) => l.tier === 1)?.humans === 20 && leagues1.filter((l) => l.tier === 2).every((l) => l.humans >= 12), "season 1: 20 teams at the top, the other 25 shared below with computer teams");

  // transfers: 3 a day once you've played
  const t0 = await read((db) => structuredClone(db.managerTeams[id(0)]));
  const fresh = randomXI(t0.formation as "4-4-2");
  const err = await M.saveTeam(id(0), { squad: fresh }).then(() => null, (e: Error) => e.message);
  const fourNew = fresh.filter((x) => !t0.locked!.includes(x)).length > 3;
  check(!fourNew || /up to 3/.test(err ?? ""), "transfers: more than 3 new footballers in a day is refused");

  // a late team joins mid-season in a computer team's place
  await ensurePlayer(id(99));
  await M.createTeam(id(99), "Late Comers");
  const lateXI = randomXI("4-4-2"); // saved straight into the data: saveTeam would join by today's real clock
  await mutate((db) => { Object.assign(db.managerTeams[id(99)], { tactic: "attack", squad: lateXI }); M.joinSeason(db, db.managerTeams[id(99)], at(5, 10)); });
  const late = await read((db) => { const t = db.managerTeams[id(99)]; const l = t.league ? db.managerLeagues[t.league] : null; return { l: l?.id, since: l?.slots.find((s) => s.pid === id(99))?.since, tier: l?.tier }; });
  check(late.tier === 2 && late.since === 6, `mid-season: a late team takes a computer team's place from the next matchday (${JSON.stringify(late)})`);

  for (let d = 5; d < 21; d++) await play(d);
  const s1 = await read((db) => {
    const ls = Object.values(db.managerLeagues).filter((l) => l.season === 1);
    const days = ls.map((l) => Object.values(db.managerDays).filter((x) => x[l.id]).length);
    const tables = ls.map((l) => M.table(db, l));
    const lateRow = tables.flat().find((x) => x.name === "Late Comers");
    return { days, ended: db.manager?.ended, games: tables.map((t) => t.reduce((n, x) => n + x.p, 0)), lateP: lateRow?.p, coins: db.players[id(0)].coins ?? 0,
      history: Object.values(db.managerTeams).filter((t) => t.history.length).length, payouts: Object.keys(db.payouts).filter((k) => k.startsWith("manager:")).length };
  });
  check(s1.days.every((n) => n === MATCHDAYS) && s1.ended === 1, `season 1: all 19 matchdays played once in every league (${s1.days.join(",")})`);
  check(s1.games[0] === LEAGUE_SIZE * MATCHDAYS, `season 1: the top table has every game (${s1.games[0]} team-games)`);
  check(s1.lateP === MATCHDAYS - 5, `mid-season: the late team's table counts its own ${MATCHDAYS - 5} games (${s1.lateP})`);
  check(s1.coins > 0 && s1.payouts === N + 1 && s1.history === N + 1, `season 1: coins paid, final positions recorded (${s1.coins} coins, ${s1.payouts} payouts)`);
  const coinsBefore = s1.coins;
  await mutate((db) => M.settle(db, at(20, 23)));
  check((await read((db) => db.players[id(0)].coins ?? 0)) === coinsBefore, "settling again pays nothing twice");

  // ---- season 2: promotion and relegation ----
  const moves = await read((db) => Object.values(db.managerTeams).map((t) => ({ pid: t.pid, last: t.history[0], next: t.nextTier })));
  await play(21);
  const s2 = await read((db) => Object.fromEntries(Object.values(db.managerTeams).map((t) => [t.pid, db.managerLeagues[t.league!]?.tier])));
  const relegated = moves.filter((m) => m.last?.tier === 1 && m.last.pos > 17);
  const promoted = moves.filter((m) => m.last?.tier === 2 && m.last.pos <= 3);
  check(relegated.length === 3 && relegated.every((m) => s2[m.pid] === 2), "season 2: the top league's bottom 3 go down");
  check(promoted.filter((m) => s2[m.pid] === 1).length === 3, `season 2: promoted teams fill the 3 places at the top (${promoted.length} earned it)`);

  // ---- the engine ----
  let goals = 0, homeWins = 0, draws = 0, strongWins = 0;
  const G = 3000;
  for (let i = 0; i < G; i++) {
    const a = botSide(`h${i}`, 3), b = botSide(`a${i}`, 3);
    const m = playMatch(a, b, `m${i}`);
    goals += m.hg + m.ag; if (m.hg > m.ag) homeWins++; if (m.hg === m.ag) draws++;
    const s = playMatch(botSide(`s${i}`, 1), botSide(`w${i}`, 5), `x${i}`);
    if (s.hg > s.ag) strongWins++;
  }
  const avg = goals / G;
  check(avg > 2.2 && avg < 3.2, `engine: ${avg.toFixed(2)} goals a game (want 2.2–3.2)`);
  check(homeWins / G > 0.38 && homeWins / G < 0.55 && draws / G > 0.18 && draws / G < 0.32, `engine: home wins ${(100 * homeWins / G).toFixed(0)}%, draws ${(100 * draws / G).toFixed(0)}%`);
  check(strongWins / G > 0.6 && strongWins / G < 0.92, `engine: a top-tier side beats a bottom-tier one ${(100 * strongWins / G).toFixed(0)}% of the time`);
  const m = playMatch(botSide("x", 1), botSide("y", 1), "same");
  check(JSON.stringify(m) === JSON.stringify(playMatch(botSide("x", 1), botSide("y", 1), "same")), "engine: a match plays out the same every time");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll manager checks passed");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
