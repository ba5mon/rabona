/**
 * DAILY GOLAZO's run on the pitch: the clock and the moves. The server checks answers and keeps the score
 * (src/server/golazo.ts); this plays out what it says. React (GolazoGame.tsx) shows the questions and cards from
 * the snapshots this sends; the pitch itself is drawn here every frame (scene.ts).
 * - Right answer: the defender slides in, you knock the ball past him and hop over his leg.
 * - Wrong answer with the spare heart: his slide catches the ball, it pops up, you stagger and carry on (−50).
 * - Wrong answer without it: he takes you down and the run is over.
 * - All five beaten: you shoot, the keeper dives the wrong way, GOLAZO (+250).
 */
import { GOAL, SECONDS, SPARE, type Result } from "./rules";
import { DEF, GOAL_Z, SHOT, START, clamp01, createScene, spot, type Body, type Defender, type SceneState } from "./scene";
import { sfx } from "@/lib/sfx";

export type Phase = "idle" | "ask" | "checking" | "beat" | "stumble" | "tackle" | "tackled" | "shoot" | "scored" | "over";
/** The server's verdict on an answer. */
export interface Verdict { ok: boolean; outcome: Result; answer: string; points: number; secs: number; timedOut: boolean }
export interface Snapshot {
  phase: Phase; stage: number; deadline: number;
  results: Result[]; points: number[]; times: number[]; typed: string[];
  hearts: number; goal: boolean; score: number; time: number;
  /** The answer just given: right or not, and what it was. */
  last: { ok: boolean; answer: string; points: number; secs: number; timedOut: boolean } | null;
}
export type Callout = { text: string; tone: "good" | "bad" | "goal" };

const ease = (t: number) => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const eo = (t: number) => 1 - (1 - t) * (1 - t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A defender's tackle: where he ends up, and the grass he kicks up (he slides `reach` m across, `fwd` m toward you). */
function slideState(d: Body, side: number, u: number, reach: number, fwd = 0) {
  const x = d.x + side * reach * eo(u), z = d.z + fwd * eo(u);
  const dust = u > 0 ? Array.from({ length: 5 }, (_, j) => ({ x: lerp(d.x, x, j / 5), z: lerp(d.z, z, j / 5) + 0.2, age: clamp01(u * 1.3 - j * 0.12) })) : [];
  return { def: { x, z, pose: u > 0 ? "slide" : null, dir: side, ready: false } as Defender, dust };
}

export function createGolazo(canvas: HTMLCanvasElement, on: {
  change: (s: Snapshot) => void; callout: (c: Callout) => void; runOver: (s: Snapshot) => void;
  /** The clock ran out on the current question: tell the server (an empty answer). */
  timeout: () => void;
}) {
  const scene = createScene(canvas);
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let phase: Phase = "idle", stage = 0, deadline = 0, hearts = SPARE, goalBonus = 0;
  let results: Result[] = [], points: number[] = [], times: number[] = [], typed: string[] = [];
  let passed: Defender[] = [], downPose: { player: SceneState["player"]; def: Defender; ball: Body; i: number } | null = null;
  let anim: { t0: number; dur: number; from: Body; hit?: number; scored?: boolean } | null = null;
  let player: Body = { ...START }, last: Snapshot["last"] = null;
  let raf = 0, prev = 0, alive = true;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (fn: () => void, ms: number) => { timers.push(setTimeout(() => alive && fn(), ms)); };

  const score = () => Math.max(0, points.reduce((s, p) => s + p, 0) + goalBonus);
  const snap = (): Snapshot => ({
    phase, stage, deadline, results: [...results], points: [...points], times: [...times], typed: [...typed], hearts,
    goal: goalBonus > 0, score: score(), time: +times.reduce((s, t) => s + t, 0).toFixed(1), last,
  });
  const emit = () => on.change(snap());

  function ask(msLeft = SECONDS * 1000) {
    phase = "ask"; anim = null; deadline = Date.now() + msLeft;
    emit();
  }
  /** Start a run, or carry on with one already under way (the page was reloaded): the defenders already passed lie on the grass. */
  function start(r: { stage: number; hearts: number; res: Result[]; points: number[]; secs: number[]; msLeft: number }) {
    stage = r.stage; results = [...r.res]; points = [...r.points]; times = [...r.secs]; typed = []; goalBonus = 0; hearts = r.hearts; downPose = null;
    passed = DEF.map((d, i) => { const from = i === 0 ? START : spot(i); return slideState(d, d.x > from.x ? -1 : 1, 1, 2.0).def; });
    player = { ...(stage === 0 ? START : spot(stage)) }; last = null; scene.snapCamera();
    ask(r.msLeft);
  }
  /** The answer is on its way to the server: the clock stops while it's checked. */
  function checking() { if (phase === "ask") { phase = "checking"; emit(); } }
  /** Play out the server's verdict on the current question. */
  function resolve(v: Verdict) {
    if (phase !== "ask" && phase !== "checking") return;
    const ok = v.ok, secs = v.secs;
    times[stage] = secs;
    const t0 = performance.now(), from = { ...player };
    if (v.outcome === "beat") {
      points[stage] = v.points; results[stage] = "beat";
      sfx.kick(0.4); later(() => sfx.kick(0.15), reduce ? 0 : 300);
      on.callout({ text: `+${points[stage]}`, tone: "good" });
      phase = "beat"; anim = { t0, dur: reduce ? 300 : 1500, from };
    } else if (v.outcome === "miss") {
      hearts = Math.max(0, hearts - 1); points[stage] = v.points; results[stage] = "miss";
      sfx.kick(0.2); later(() => sfx.groan(), reduce ? 0 : 450);
      on.callout({ text: `−${Math.abs(v.points)}`, tone: "bad" });
      phase = "stumble"; anim = { t0, dur: reduce ? 300 : 1700, from };
    } else {
      points[stage] = v.points; results[stage] = "out";
      sfx.kick(0.3); later(() => { sfx.whistle(1); sfx.groan(); }, reduce ? 0 : 350);
      on.callout({ text: "Tackled!", tone: "bad" });
      phase = "tackle"; anim = { t0, dur: reduce ? 300 : 1400, from };
    }
    last = { ok, answer: v.answer, points: v.points, secs, timedOut: v.timedOut };
    emit();
  }
  function next(now: number) {
    stage++;
    if (stage === 5) { phase = "shoot"; anim = { t0: now, dur: reduce ? 500 : 1600, from: { ...SHOT } }; on.callout({ text: "Shoot!", tone: "good" }); emit(); }
    else ask();
  }

  // ---------- the loop: runs the clock, moves the players, draws the pitch ----------
  function frame(now: number) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
    if (phase === "ask" && Date.now() >= deadline) { phase = "checking"; emit(); on.timeout(); }
    const t = now / 1000;
    const st: SceneState = {
      t, dt, player: { x: player.x, z: player.z }, ball: null, ballSpin: 0, cam: "follow", ripple: 0, marker: false, confetti: false, roar: false, dust: [],
      defs: DEF.map((d, i) => (i < stage && passed[i] ? passed[i] : { x: d.x, z: d.z, ready: i === stage })),
      keeper: { x: Math.sin(t * 1.3) * 1.2, ready: true },
    };
    if (phase === "ask" || phase === "idle" || phase === "checking") {
      const s = stage === 0 ? START : spot(stage);
      player = { x: s.x, z: s.z };
      st.player = { x: s.x, z: s.z, run: 0.22 };
      st.ball = { x: s.x + 0.45, y: 0.2, z: s.z - 0.8 }; st.ballSpin = 2;
      st.defs[stage].x += Math.sin(t * 2.4) * 0.5;
      st.marker = phase === "ask";
    } else if (phase === "beat" && anim) {
      // the defender slides in; you knock the ball past him and hop over his leg
      const p = Math.min(1, (now - anim.t0) / anim.dur), d = DEF[stage], to = spot(stage + 1);
      const side = d.x > anim.from.x ? -1 : 1, mid = { x: d.x + side * 2.4, z: d.z };
      const x = p < .5 ? lerp(anim.from.x, mid.x, ease(p * 2)) : lerp(mid.x, to.x, ease((p - .5) * 2)), z = lerp(anim.from.z, to.z, p);
      const hu = clamp01((p - .36) / .26), lift = Math.sin(hu * Math.PI) * 0.55;
      const sl = slideState(d, side, clamp01((p - .18) / .34), 2.0);
      st.defs[stage] = sl.def; st.dust = sl.dust;
      player = { x, z };
      st.player = { x, z, y: lift, run: 1, pose: hu > 0 && hu < 1 ? "jump" : undefined };
      st.ball = { x: x + 0.3, y: 0.2 + Math.sin(hu * Math.PI) * 0.75, z: z - 0.8 }; st.ballSpin = 10;
      if (p >= 1) { passed[stage] = sl.def; next(now); }
    } else if (phase === "stumble" && anim) {
      // you run into him (contact at p = .4): the ball pops up, you stagger, win it back and carry on past
      const p = Math.min(1, (now - anim.t0) / anim.dur), d = DEF[stage], to = spot(stage + 1);
      const side = d.x > anim.from.x ? -1 : 1;
      const zc = d.z + 2.2, wob = p > .4 && p < .75 ? Math.sin(p * 40) * 0.18 : 0;
      const x = (p < .4 ? anim.from.x : lerp(anim.from.x, to.x, ease((p - .4) / .6))) + wob;
      const z = p < .4 ? lerp(anim.from.z, zc, eo(p / .4)) : p < .7 ? zc - (p - .4) * 1.5 : lerp(zc - .45, to.z, ease((p - .7) / .3));
      const sl = slideState(d, side, clamp01((p - .12) / .3), Math.abs(anim.from.x - d.x), 1.3);
      st.defs[stage] = sl.def; st.dust = sl.dust;
      player = { x, z };
      st.player = { x, z, run: p > .75 ? 1 : 0.6, pose: p > .38 && p < .75 ? "stumble" : undefined };
      const bu = clamp01((p - .38) / .37);
      st.ball = { x: x + 0.3 + Math.sin(bu * Math.PI) * 0.8 * -side, y: 0.2 + Math.sin(bu * Math.PI) * 1.1, z: z - 0.8 }; st.ballSpin = 14;
      if (p >= 1) { passed[stage] = sl.def; next(now); }
    } else if (phase === "tackle" && anim) {
      // out of hearts: you run straight into the slide, he takes the ball and you go down
      const p = Math.min(1, (now - anim.t0) / anim.dur), d = DEF[stage];
      const side = d.x > anim.from.x ? -1 : 1, reach = Math.abs(anim.from.x - d.x) + 0.2;
      const sl = slideState(d, side, clamp01((p - .05) / .32), reach, 1.8);
      st.defs[stage] = sl.def; st.dust = sl.dust;
      const hz = lerp(anim.from.z, d.z + 2.9, eo(clamp01(p / .37)));
      st.player = { x: anim.from.x, z: hz, run: p < .37 ? 1 : 0, pose: p < .37 ? undefined : p < .55 ? "stumble" : "sit" };
      const bp = clamp01((p - .37) / .63), bdir = -side;
      st.ball = p < .37 ? { x: anim.from.x + 0.3, y: 0.2, z: hz - 0.8 }
        : { x: anim.from.x + 0.3 + bp * 5 * bdir, y: 0.2 + Math.sin(bp * Math.PI) * 0.9, z: d.z + 2.1 + bp * 1.2 };
      st.ballSpin = 14;
      if (p >= 1) {
        downPose = { player: st.player, def: { ...sl.def }, ball: { ...st.ball }, i: stage }; anim = null; phase = "tackled"; emit();
        later(() => { phase = "over"; emit(); on.runOver(snap()); }, 700);
      }
    } else if ((phase === "tackled" || phase === "over") && downPose) {
      st.player = downPose.player; st.defs[downPose.i] = downPose.def; st.ball = downPose.ball;
    } else if (phase === "shoot" && anim) {
      const p = Math.min(1, (now - anim.t0) / anim.dur);
      player = { ...SHOT };
      st.player = { x: SHOT.x, z: SHOT.z, kickT: p < .3 ? p : null, pose: p < .3 ? "kick" : p < .5 ? "strike" : undefined, run: p >= .5 ? 0.35 : 0 };
      st.cam = "shot";
      const target = { x: 2.8, y: 1.9, z: GOAL_Z - 0.5 }, bp = clamp01((p - .15) / .3);
      st.ball = bp < 1 ? { x: lerp(SHOT.x + 0.45, target.x, bp), y: lerp(0.2, target.y, bp) + Math.sin(bp * Math.PI) * 0.7, z: lerp(SHOT.z - 0.8, target.z, bp) }
        : { x: target.x, y: Math.max(0.2, target.y - (p - .45) * 6), z: GOAL_Z - 1.9 };
      st.ballSpin = 18;
      if (p >= .15 && p < .2 && !anim.hit) sfx.kick(1);
      const kp = clamp01((p - .18) * 3.5);
      st.keeper = p < .18 ? { x: 0, ready: true } : { x: lerp(0, -2.6, ease(kp)), y: Math.sin(kp * Math.PI) * 0.7, lie: 1, lieT: kp };
      if (bp >= 1) { anim.hit ??= now; st.ripple = 0.6 * Math.exp(-(now - anim.hit) / 350); }
      if (p >= .5 && !anim.scored) { anim.scored = true; goalBonus = GOAL; sfx.goal(1); sfx.roar(1); on.callout({ text: "GOAL!", tone: "goal" }); emit(); }
      st.roar = p >= .5;
      if (p >= 1) { anim = null; phase = "scored"; emit(); later(() => { phase = "over"; emit(); on.runOver(snap()); }, 600); }
    } else if (phase === "scored" || phase === "over") {
      st.player = { x: SHOT.x, z: SHOT.z, run: 0.35 };
      st.cam = "shot"; st.ball = { x: 2.8, y: 0.2, z: GOAL_Z - 1.9 };
      st.keeper = { x: -2.6, lie: 1, lieT: 1 };
      st.confetti = !reduce && phase === "scored"; st.roar = phase === "scored";
    }
    scene.draw(st);
  }
  raf = requestAnimationFrame(frame);

  return {
    start, checking, resolve,
    /** Back to the halfway line with nobody beaten (the screen before a run, or after the day). */
    idle() { phase = "idle"; stage = 0; passed = []; downPose = null; player = { ...START }; scene.snapCamera(); emit(); },
    destroy() { alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); scene.destroy(); },
  };
}
