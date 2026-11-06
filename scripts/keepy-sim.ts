/**
 * Keepy-Uppy difficulty check: plays many runs with simulated players against the real game code (src/lib/keepy.ts)
 * and prints how many touches they get. Target from the owner: a casual player gets about 10–15 touches.
 *   npx tsx scripts/keepy-sim.ts [runs per player type, default 400]
 * Player types:
 *   casual  - human timing jitter (σ ≈ 70 ms), taps anywhere on the ball (σ ≈ 5 units), now and then taps too early
 *   good    - steady timing (σ ≈ 35 ms), aims at the middle (σ ≈ 2.5 units), waits for the kick zone
 *   masher  - hammers the ball about 7 times a second (σ ≈ 6 units) whenever it's coming down: must not beat casual by much
 * Every run also goes through replayKeepy, the server's check, which must give exactly the same score.
 */
import { KEEPY, inReach, newKeepy, replayKeepy, stepKeepy, type KeepyState, type Tap } from "../src/lib/keepy";

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

type Bot = { name: string; timing: number; aim: number; early: number; trigger: () => number };
const BOTS: Bot[] = [
  { name: "casual", timing: 4.2, aim: 5, early: 0.2, trigger: () => KEEPY.HEAD_Y + 4 + rnd() * 18 },
  { name: "good", timing: 2.1, aim: 2.5, early: 0, trigger: () => KEEPY.HEAD_Y + 8 + rnd() * 8 },
];

function play(bot: Bot | "spam", day: string): { touches: number; score: number; taps: Tap[]; s: KeepyState } {
  const s = newKeepy(day), taps: Tap[] = [];
  let planned = -1, aimX = 0, aimY = 0, armed = true, trig = 0;
  // the first touch: the ball waits on the foot; the bot kicks it off after a moment
  planned = 30;
  while (!s.over && s.f < KEEPY.MAX_FRAMES) {
    if (bot === "spam") {
      const mash = s.f === 30 || (s.started && s.vy > 0 && s.y > KEEPY.HEAD_Y - 30 && s.f % 8 === 0);
      if (mash) { const t: Tap = [s.f, Math.round((s.x + gauss() * 6) * 100) / 100, Math.round((s.y + gauss() * 6) * 100) / 100]; taps.push(t); stepKeepy(s, { x: t[1], y: t[2] }); continue; }
      stepKeepy(s); continue;
    }
    // plan a tap when the falling ball passes the bot's trigger height (or a bit early, sometimes)
    if (s.started && armed && s.vy > 0) {
      if (!trig) trig = rnd() < bot.early ? KEEPY.HEAD_Y - 6 - rnd() * 14 : bot.trigger();
      if (s.y >= trig) { planned = s.f + Math.max(0, Math.round(gauss() * bot.timing)); armed = false; }
    }
    if (s.f === planned) {
      aimX = s.x + gauss() * bot.aim; aimY = s.y + gauss() * bot.aim;
      const t: Tap = [s.f, Math.round(aimX * 100) / 100, Math.round(aimY * 100) / 100];
      taps.push(t);
      const before = s.touches;
      const ev = stepKeepy(s, { x: t[1], y: t[2] });
      planned = -1;
      if (s.touches > before) { armed = true; trig = 0; }
      else if (ev.some((e) => e.kind === "whiff")) {
        // too early or off target: try again once the player has recovered, if the ball is still there
        planned = s.f + 12 + Math.max(0, Math.round(Math.abs(gauss()) * bot.timing));
      }
      continue;
    }
    stepKeepy(s);
  }
  return { touches: s.touches, score: s.score, taps, s };
}

const runs = Number(process.argv[2] ?? 400);
const pct = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
let mismatches = 0;
for (const bot of [...BOTS, "spam" as const]) {
  const touches: number[] = [];
  for (let i = 0; i < runs; i++) {
    const day = `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`;
    const r = play(bot, day);
    touches.push(r.touches);
    const rep = replayKeepy(day, r.taps);
    if (rep.score !== r.score || rep.touches !== r.touches) mismatches++;
  }
  touches.sort((a, b) => a - b);
  const mean = touches.reduce((a, b) => a + b, 0) / touches.length;
  console.log(`${(bot === "spam" ? "masher" : bot.name).padEnd(8)} median ${String(pct(touches, 0.5)).padStart(4)}  `
    + `25–75% ${pct(touches, 0.25)}–${pct(touches, 0.75)}  10–90% ${pct(touches, 0.1)}–${pct(touches, 0.9)}  mean ${mean.toFixed(1)}`);
}
console.log(`server replay mismatches: ${mismatches}`);
void inReach;
