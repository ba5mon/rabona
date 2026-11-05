/**
 * Keepy-Uppy: the free arcade mode. Tap the ball to keep it in the air; where you tap sends it the other way, and a
 * dead-centre tap is PERFECT (combo bonus). Gravity grows and wind gusts start as the count goes up.
 *
 * This file is the whole game logic, shared by the browser (to play) and the server (to replay a run from its taps
 * and work out the score itself, so a score can't be faked). It must stay deterministic: fixed 60 Hz steps, only
 * + - * / and comparisons on numbers (identical in every JavaScript engine), and its own seeded random numbers.
 */

export const KEEPY = {
  W: 100, // playfield width (game units)
  H: 160, // height
  GROUND: 148, // the grass line: the ball touching it ends the run
  R: 3.5, // ball radius (a real ball is about an eighth of a player's height)
  HZ: 60, // simulation steps per second
  START_Y: 142, // the ball waits here (on the player's foot) before the first touch
  MAX_FRAMES: 60 * 60 * 20, // a run can't last longer than 20 minutes
  MAX_TAPS: 6000,
} as const;

const DT = 1 / KEEPY.HZ;
const HIT_R = 14; // the tappable area around the ball: fingers are bigger than the ball on screen
const BOUNCE = 80; // how high a touch sends the ball (units), whatever the gravity
/** Gravity: gentle at first, then the ball comes down faster and faster (less time to react), capped. */
const gravity = (touches: number) => 230 + (touches < 140 ? touches : 140) * 5;
const MIN_GAP = 8; // frames between two touches
const WIND_EVERY = KEEPY.HZ * 4; // a new gust every 4 seconds

/** A tap: [frame it lands on, x, y] in game units. */
export type Tap = [number, number, number];

export interface KeepyState {
  f: number; // frames since the run started
  x: number; y: number; vx: number; vy: number;
  started: boolean; over: boolean;
  touches: number; perfects: number; combo: number; score: number;
  lastHit: number;
  wind: number; // horizontal push, units/s²
  seed: number; // random state
}

export type KeepyEvent = { kind: "touch"; perfect: boolean; points: number; combo: number } | { kind: "over" } | { kind: "gust"; wind: number };

/** Small seeded generator (mulberry32 over a string hash): same numbers on every device for the same day. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function next(st: KeepyState): number {
  let a = (st.seed + 0x6d2b79f5) | 0;
  st.seed = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  a = (t ^ (t >>> 14)) >>> 0;
  return a / 4294967296;
}

/** A new run. `day` (YYYY-MM-DD, UTC) picks the day's wind pattern, the same for everyone. */
export function newKeepy(day: string): KeepyState {
  return {
    f: 0, x: KEEPY.W / 2, y: KEEPY.START_Y, vx: 0, vy: 0, started: false, over: false,
    touches: 0, perfects: 0, combo: 0, score: 0, lastHit: -MIN_GAP, wind: 0, seed: hash(`keepy:${day}`) | 0,
  };
}

/** Does a tap at (tx, ty) reach the ball right now? */
export function canTouch(s: KeepyState, tx: number, ty: number): boolean {
  if (s.over || s.f - s.lastHit < MIN_GAP || s.vy < -120) return false; // can't touch a ball that's shooting up
  const dx = tx - s.x, dy = ty - s.y;
  return dx * dx + dy * dy <= HIT_R * HIT_R;
}

/** Advance one frame, applying a tap first if there is one. Returns what happened (for sounds and effects). */
export function stepKeepy(s: KeepyState, tap?: { x: number; y: number }): KeepyEvent[] {
  const ev: KeepyEvent[] = [];
  if (s.over) return ev;
  if (tap && canTouch(s, tap.x, tap.y)) {
    const off = (s.x - tap.x) / HIT_R; // -1 (tapped its right side) … 1 (its left side)
    const perfect = off > -0.22 && off < 0.22;
    s.vx = off * 95 + s.vx * 0.3;
    s.vy = -Math.sqrt(2 * gravity(s.touches) * BOUNCE); // same height, shorter flight as gravity grows
    s.touches++;
    s.combo = perfect ? s.combo + 1 : 0;
    if (perfect) s.perfects++;
    const points = 1 + (perfect ? (s.combo < 5 ? s.combo : 5) : 0);
    s.score += points;
    s.lastHit = s.f;
    s.started = true;
    ev.push({ kind: "touch", perfect, points, combo: s.combo });
  }
  if (s.started) {
    // Gusts from 10 touches on, stronger as the count grows (capped).
    if (s.touches >= 10 && s.f % WIND_EVERY === 0) {
      const strength = (s.touches < 120 ? s.touches : 120) / 120;
      s.wind = (next(s) * 2 - 1) * 95 * strength;
      ev.push({ kind: "gust", wind: s.wind });
    }
    const g = gravity(s.touches);
    s.vy += g * DT;
    s.vx += s.wind * DT;
    s.vx *= 0.996;
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    if (s.x < KEEPY.R) { s.x = KEEPY.R; s.vx = (s.vx < 0 ? -s.vx : s.vx) * 0.8; }
    if (s.x > KEEPY.W - KEEPY.R) { s.x = KEEPY.W - KEEPY.R; s.vx = -(s.vx < 0 ? -s.vx : s.vx) * 0.8; }
    if (s.y < KEEPY.R) { s.y = KEEPY.R; s.vy = (s.vy < 0 ? -s.vy : s.vy) * 0.5; }
    if (s.y >= KEEPY.GROUND - KEEPY.R) { s.y = KEEPY.GROUND - KEEPY.R; s.over = true; ev.push({ kind: "over" }); }
  }
  s.f++;
  return ev;
}

export interface KeepyResult { score: number; touches: number; perfects: number; frames: number; finished: boolean }

/**
 * Replay a run from its taps (the server's check). Taps must be in frame order; a tap that misses the ball simply
 * does nothing, exactly as in the game. Unfinished runs (the ball never dropped) aren't valid scores.
 */
export function replayKeepy(day: string, taps: Tap[]): KeepyResult {
  const s = newKeepy(day);
  let i = 0;
  while (!s.over && s.f < KEEPY.MAX_FRAMES) {
    let tap: { x: number; y: number } | undefined;
    while (i < taps.length && taps[i][0] < s.f) i++; // a stale tap (shouldn't happen) is dropped
    if (i < taps.length && taps[i][0] === s.f) { tap = { x: taps[i][1], y: taps[i][2] }; i++; }
    stepKeepy(s, tap);
    if (!s.started && s.f > KEEPY.HZ * 120) break; // never kicked off
  }
  return { score: s.score, touches: s.touches, perfects: s.perfects, frames: s.f, finished: s.over };
}

/** Check a submitted tap list is well-formed before replaying it. */
export function validTaps(x: unknown): x is Tap[] {
  if (!Array.isArray(x) || x.length > KEEPY.MAX_TAPS) return false;
  let last = -1;
  for (const t of x) {
    if (!Array.isArray(t) || t.length !== 3) return false;
    const [f, tx, ty] = t;
    if (!Number.isInteger(f) || f <= last || f < 0 || f > KEEPY.MAX_FRAMES) return false;
    // A tap outside the playfield is just a miss (it can't reach the ball), not a broken run.
    if (typeof tx !== "number" || typeof ty !== "number" || !(Math.abs(tx) < 1000) || !(Math.abs(ty) < 1000)) return false;
    last = f;
  }
  return true;
}
