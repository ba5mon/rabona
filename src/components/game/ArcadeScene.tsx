"use client";
import { useEffect, useRef, useState } from "react";
import type { RarityId } from "@/lib/shared";
import { sfx } from "@/lib/sfx";
import { T } from "@/components/T";

/**
 * 16-bit penalty shootout drawn on a 160×100 canvas and scaled up with crisp pixels.
 * Every answer is a shot: the rarer the answer, the better the finish. Wrong answers are saved.
 */

export type Outcome = RarityId | "save" | "timeout";
export interface Shot { id: number; outcome: Outcome }

const W = 160;
const H = 100;
const GOAL_LINE = 40;
const BAR = 22;
const SPOT = { x: 80, y: 58 };
const STRIKER_IDLE = { x: 73, y: 70 };
const STRIKER_KICK = { x: 76, y: 46 }; // boot level with the ball on the spot at the moment of the kick
const RUNUP = 420;

interface ShotPlan { target: [number, number]; curl: number; flight: number; dive: number; diveDelay: number; callout: string; color: string; level: number }

const PLANS: Record<Exclude<Outcome, "timeout">, ShotPlan> = {
  common: { target: [70, 36], curl: 0, flight: 420, dive: -10, diveDelay: 0.25, callout: "Goal!", color: "#d9d4ff", level: 0.15 },
  unusual: { target: [99, 35], curl: 2, flight: 460, dive: 12, diveDelay: 0.45, callout: "Nice finish!", color: "#7cf03d", level: 0.3 },
  rare: { target: [60, 30], curl: -3, flight: 520, dive: -14, diveDelay: 0.55, callout: "What a strike!", color: "#3ee6ff", level: 0.5 },
  very_rare: { target: [101, 26], curl: 5, flight: 620, dive: -16, diveDelay: 0.3, callout: "Top bins!", color: "#c77dff", level: 0.7 },
  legendary: { target: [58, 25], curl: -9, flight: 720, dive: 0, diveDelay: 1, callout: "Worldie!", color: "#ff9f1c", level: 0.9 },
  one_in_a_million: { target: [102, 25], curl: 14, flight: 1300, dive: -18, diveDelay: 0.7, callout: "Rabona!!!", color: "#ffd23f", level: 1 },
  save: { target: [80, 31], curl: 0, flight: 480, dive: 0, diveDelay: 0, callout: "Saved!", color: "#ff4d6d", level: 0 },
};

/** Milliseconds from the start of a shot until the ball arrives, so other UI can sync to it. */
export function shotDuration(outcome: Outcome): number {
  return outcome === "timeout" ? 0 : RUNUP + PLANS[outcome].flight;
}

// ---------- sprites ----------
const STRIKER = {
  idle: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", "..PP..PP..", "..FF..FF..", "..WW..WW..", "..WW..WW..", ".BBB..BBB."],
  runA: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", ".PP...PP..", ".FF....FF.", ".WW....WW.", "WW......WW", "BB......BB"],
  runB: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", "..PP..PP..", "..FF..FF..", "...WWWW...", "...WWWW...", "..BBBBBB.."],
  kick: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", "..PP..PP..", "..FF..FF..", "..WW..BB..", "..WW......", ".BBB......"],
  // The rabona (seen from behind; ball on the right): the right leg plants beside the ball, the left leg
  // swings out (wind-up), whips across BEHIND the standing leg so the legs cross (strike), and carries on
  // across to the right (follow-through). The kicking leg is a shade darker (R skin, Q sock) so the cross reads.
  // A leg swung outward instead would be a trivela.
  rabonaWind: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", ".PPP..PP..", "QQ....FF..", "BB....WW..", "......WW..", ".....BBB.."],
  rabona: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", "..PP..PP..", "...RR.FF..", ".....RQW..", "......WQQB", ".....BBB.."],
  rabonaFollow: ["...HHHH...", "..HHHHHH..", "..HHHHHH..", "...FFFF...", ".KKKKKKKK.", "KKKSSSSKKK", "KKKKKKSKKK", "FKKKSSSKKF", "F.KKSKKK.F", "..KKSSSK..", "..PPPPPP..", "...PPPPP..", ".....RRRQ.", "......WWQB", "......WW..", ".....BBB.."],
  cheer: ["F..HHHH..F", "F.HHHHHH.F", "FKHHHHHHKF", ".K.FFFF.K.", ".KKKKKKKK.", "..KSSSSK..", "..KKKKSK..", "..KKSSSK..", "..KKSKKK..", "..KKSSSK..", "..PPPPPP..", "..PP..PP..", "..FF..FF..", "..WW..WW..", "..WW..WW..", ".BBB..BBB."],
};
const KEEPER = {
  ready: ["....HHHH....", "...HHHHHH...", "...FEFFEF...", "....FFFF....", "..YYYYYYYY..", "GYYYYYYYYYYG", "G.YYDDDDYY.G", "..YYYYYYYY..", "..PPPPPPPP..", "..PP....PP..", "..FF....FF..", "..WW....WW..", ".BBB....BBB."],
  catch: ["....HHHH....", "...HHHHHH...", "...FEFFEF...", "....FFFF....", "..YYYYYYYY..", "..YGGOOGGY..", "..YGOOOOGY..", "..YYGOOGYY..", "..PPPPPPPP..", "..PP....PP..", "..FF....FF..", "..WW....WW..", ".BBB....BBB."],
};
const BALL = [".WWW.", "WWBWW", "WBBBW", "WWBWW", ".WWW."];
const BALL_SMALL = [".W.", "WBW", ".W."];

type Pal = Record<string, string>;
const BASE_PAL: Pal = { H: "#3a2414", F: "#e8b48a", E: "#07051a", P: "#1b1f3b", W: "#fff6e3", B: "#07051a", Y: "#ffd23f", D: "#ff9f1c", G: "#7cf03d", O: "#fff6e3", R: "#c98f6a", Q: "#cfc6b4" };

function draw(ctx: CanvasRenderingContext2D, sprite: string[], x: number, y: number, pal: Pal, flip = false) {
  const w = sprite[0].length;
  for (let r = 0; r < sprite.length; r++)
    for (let c = 0; c < w; c++) {
      const ch = sprite[r][flip ? w - 1 - c : c];
      if (ch === ".") continue;
      ctx.fillStyle = pal[ch] ?? "#f0f";
      ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1);
    }
}

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Static parts: stands, ad boards, pitch stripes, lines, goal frame and net. */
function paintBackground(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1d1648";
  g.fillRect(0, 0, W, 16);
  for (let y = 0; y < 16; y += 4) { g.fillStyle = y % 8 ? "#241b57" : "#1a1442"; g.fillRect(0, y, W, 2); }
  const boards = ["#ff4d6d", "#3ee6ff", "#ffd23f", "#7cf03d", "#ff9f1c", "#c77dff"];
  for (let x = 0; x < W; x += 20) { g.fillStyle = boards[(x / 20) % boards.length]; g.fillRect(x, 15, 20, 3); g.fillStyle = "#07051a"; g.fillRect(x + 3, 16, 14, 1); }
  for (let y = 18; y < H; y += 6) { g.fillStyle = Math.floor((y - 18) / 6) % 2 ? "#3a9e47" : "#43ad50"; g.fillRect(0, y, W, 6); }
  // net
  g.fillStyle = "#2c6e36";
  g.fillRect(55, BAR, 50, GOAL_LINE - BAR);
  g.fillStyle = "rgba(255,246,227,.35)";
  for (let x = 56; x < 105; x += 3) g.fillRect(x, BAR + 1, 1, GOAL_LINE - BAR - 1);
  for (let y = BAR + 2; y < GOAL_LINE; y += 3) g.fillRect(55, y, 50, 1);
  g.fillStyle = "#fff6e3";
  g.fillRect(8, GOAL_LINE, 144, 1); // goal line
  g.fillRect(28, GOAL_LINE, 1, 24); g.fillRect(131, GOAL_LINE, 1, 24); g.fillRect(28, 64, 104, 1); // box
  g.fillRect(50, GOAL_LINE, 1, 8); g.fillRect(109, GOAL_LINE, 1, 8); g.fillRect(50, 48, 60, 1); // six-yard
  g.fillRect(79, SPOT.y + 2, 2, 1);
  for (let a = 0; a <= Math.PI; a += 0.08) g.fillRect(Math.round(80 + Math.cos(a) * 11), Math.round(64 + Math.sin(a) * 5), 1, 1); // D
  for (let x = 6; x < W - 4; x += 2) g.fillRect(x, H - 2, 1, 1);
  // goal frame
  g.fillRect(53, BAR - 1, 54, 2);
  g.fillRect(53, BAR - 1, 2, GOAL_LINE - BAR + 2);
  g.fillRect(105, BAR - 1, 2, GOAL_LINE - BAR + 2);
  g.fillStyle = "rgba(7,5,26,.35)";
  g.fillRect(55, GOAL_LINE + 1, 52, 1);
  return c;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

export function ArcadeScene({ shot, kit = ["#16a34a", "#ffffff"], demo = false, className = "" }: {
  shot: Shot | null; kit?: [string, string]; demo?: boolean; className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [callout, setCallout] = useState<{ id: number; text: string; color: string; big: boolean } | null>(null);
  const [shake, setShake] = useState(false);
  const state = useRef({ shot: null as Shot | null, start: 0, impactDone: false, kicked: 0, excite: 0, particles: [] as Particle[] });

  // New shot from the parent.
  useEffect(() => {
    if (!shot) return;
    state.current.shot = shot;
    state.current.start = performance.now();
    state.current.impactDone = false;
    if (shot.outcome === "timeout") {
      sfx.whistle(2);
      setCallout({ id: shot.id, text: "Time up!", color: "#ffd23f", big: false });
    }
  }, [shot]);

  // Attract mode: loop through finishes on the title screen.
  useEffect(() => {
    if (!demo) return;
    const order: Outcome[] = ["common", "very_rare", "save", "rare", "one_in_a_million", "unusual", "legendary"];
    let i = 0;
    const fire = () => {
      state.current.shot = { id: Date.now(), outcome: order[i++ % order.length] };
      state.current.start = performance.now();
      state.current.impactDone = false;
    };
    const first = setTimeout(fire, 600);
    const t = setInterval(fire, 3400);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [demo]);

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const bg = paintBackground();
    const rand = rng(7);
    const crowd = Array.from({ length: 150 }, (_, i) => ({
      x: (i % 50) * 3.2 + (Math.floor(i / 50) % 2) * 1.6,
      y: 2 + Math.floor(i / 50) * 4.3,
      color: ["#ff4d6d", "#3ee6ff", "#ffd23f", "#7cf03d", "#fff6e3", "#ff9f1c", "#c77dff"][Math.floor(rand() * 7)],
      skin: ["#e8b48a", "#c68863", "#8d5a3b", "#f2c9a0"][Math.floor(rand() * 4)],
      phase: rand() * 6,
    }));
    const strikerPal: Pal = { ...BASE_PAL, K: kit[0], S: kit[1] };
    // Keeper wears gold, unless that clashes with the striker's kit.
    const clash = /^#(f[a-f0-9]){1}[c-f]/i.test(kit[0]) && kit[0].toLowerCase() !== "#ffffff";
    const keeperPal: Pal = { ...BASE_PAL, ...(clash ? { Y: "#3ee6ff", D: "#1d4ed8" } : {}) };
    let raf = 0;

    const frame = (now: number) => {
      const s = state.current;
      ctx.drawImage(bg, 0, 0);
      s.excite = Math.max(0, s.excite - 0.004);

      // Crowd: bounces harder the better the finish.
      for (const p of crowd) {
        const jump = s.excite > 0.05 ? Math.round(Math.abs(Math.sin(now / (110 - s.excite * 50) + p.phase)) * (1 + s.excite * 2)) : Math.round(Math.sin(now / 900 + p.phase) * 0.6 + 0.4);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y + 2 - jump), 2, 2);
        ctx.fillStyle = p.skin;
        ctx.fillRect(Math.round(p.x), Math.round(p.y - jump), 2, 2);
      }
      // Floodlight glints.
      ctx.fillStyle = "rgba(255,246,227,.9)";
      for (const fx of [4, 152]) for (let i = 0; i < 3; i++) ctx.fillRect(fx + i * 2, 1, 1, 1);

      const shotNow = s.shot;
      const outcome = shotNow?.outcome;
      const plan = outcome && outcome !== "timeout" ? PLANS[outcome] : null;
      const t = shotNow ? now - s.start : Infinity;
      const flightT = plan ? Math.min(1, Math.max(0, (t - RUNUP) / plan.flight)) : 0;
      const after = plan ? t - RUNUP - plan.flight : 0;
      const resetAt = plan ? RUNUP + plan.flight + 3400 : 2500;
      const active = shotNow && t < resetAt;

      // ----- keeper -----
      const sway = Math.round(Math.sin(now / 380) * 5);
      let kx = 80 + (active ? 0 : sway);
      let ky = GOAL_LINE + 1;
      let diveAngle = 0;
      if (active && plan) {
        if (outcome === "save") {
          const p = Math.min(1, flightT * 1.4);
          kx = 80 + (plan.target[0] - 80) * p;
          ky = GOAL_LINE + 1 - Math.round(Math.sin(Math.min(1, flightT) * Math.PI) * 3);
        } else if (plan.dive !== 0 && flightT > plan.diveDelay) {
          const p = Math.min(1, (flightT - plan.diveDelay) / 0.5);
          kx = 80 + plan.dive * p;
          diveAngle = (plan.dive < 0 ? -1 : 1) * Math.PI / 2 * Math.min(1, p * 1.5);
        }
        if (outcome === "one_in_a_million" && after > 0) diveAngle = Math.PI; // keeper ends up flat on his back
      }
      const keeperSprite = active && outcome === "save" && flightT >= 1 ? KEEPER.catch : KEEPER.ready;
      if (diveAngle) {
        ctx.save();
        ctx.translate(Math.round(kx), ky - 6);
        ctx.rotate(Math.round(diveAngle / (Math.PI / 2)) * (Math.PI / 2));
        draw(ctx, KEEPER.ready, -6, -7, keeperPal);
        ctx.restore();
      } else {
        draw(ctx, keeperSprite, kx - 6, ky - 13, keeperPal);
      }

      // ----- ball -----
      let bx = SPOT.x;
      let by = SPOT.y;
      let shadow: [number, number] | null = [SPOT.x, SPOT.y + 3];
      let small = false;
      if (active && plan && t >= RUNUP) {
        const [tx, ty] = plan.target;
        const e = outcome === "one_in_a_million" ? flightT * flightT * (3 - 2 * flightT) : flightT;
        bx = SPOT.x + (tx - SPOT.x) * e + plan.curl * Math.sin(Math.PI * e);
        by = SPOT.y + (ty - SPOT.y) * e;
        shadow = [SPOT.x + (tx - SPOT.x) * e, SPOT.y + 3 + (GOAL_LINE - SPOT.y - 3) * e];
        small = e > 0.45;
        if (flightT >= 1) {
          if (outcome === "save") { bx = kx; by = GOAL_LINE - 8; shadow = null; small = true; }
          else { by = Math.min(GOAL_LINE - 2, ty + after / 90); shadow = null; small = true; }
        }
      }
      if (shadow) { ctx.fillStyle = "rgba(7,5,26,.45)"; ctx.fillRect(Math.round(shadow[0]) - 2, Math.round(shadow[1]), 4, 1); }
      if (!(active && outcome === "save" && flightT >= 1)) {
        if (small) draw(ctx, BALL_SMALL, bx - 1, by - 1, BASE_PAL);
        else draw(ctx, BALL, bx - 2, by - 2, BASE_PAL);
      }
      // Net ripple where the ball hit.
      if (active && plan && outcome !== "save" && after > 0 && after < 500) {
        ctx.fillStyle = "rgba(7,5,26,.35)";
        const r = 2 + Math.floor(after / 120);
        ctx.fillRect(Math.round(plan.target[0]) - r, Math.round(plan.target[1]) - r, r * 2, r * 2);
      }

      // ----- striker -----
      let sx = STRIKER_IDLE.x;
      let sy = STRIKER_IDLE.y;
      let sprite = STRIKER.idle;
      if (active && plan) {
        const rabona = outcome === "one_in_a_million";
        if (t < RUNUP) {
          const p = t / RUNUP;
          sx = STRIKER_IDLE.x + (STRIKER_KICK.x - STRIKER_IDLE.x) * p;
          sy = STRIKER_IDLE.y + (STRIKER_KICK.y - STRIKER_IDLE.y) * p;
          sprite = Math.floor(t / 90) % 2 ? STRIKER.runA : STRIKER.runB;
          if (rabona && t >= RUNUP - 150) sprite = STRIKER.rabonaWind; // plant and swing the leg out
        } else {
          sx = STRIKER_KICK.x;
          sy = STRIKER_KICK.y;
          sprite = rabona ? (t < RUNUP + 160 ? STRIKER.rabona : STRIKER.rabonaFollow) : STRIKER.kick;
          if (after > 150 && outcome !== "save") { sprite = STRIKER.cheer; sy -= Math.round(Math.abs(Math.sin(after / 160)) * 3); }
          if (after > 150 && outcome === "save") sprite = STRIKER.idle;
        }
      } else if (Math.floor(now / 600) % 2) sy -= 1;
      draw(ctx, sprite, sx - 5, sy, strikerPal);

      // ----- impact: sound, crowd, callout, fireworks -----
      if (active && plan && t >= RUNUP && s.kicked !== shotNow!.id) {
        s.kicked = shotNow!.id;
        if (!demo) sfx.kick(plan.level);
      }
      if (active && plan && flightT >= 1 && !s.impactDone) {
        s.impactDone = true;
        s.excite = plan.level;
        setCallout({ id: shotNow!.id, text: plan.callout, color: plan.color, big: plan.level >= 0.9 });
        if (plan.level >= 0.7) {
          setShake(true);
          setTimeout(() => setShake(false), 450);
        }
        if (!demo) {
          if (outcome === "save") sfx.save();
          else sfx.goal(plan.level);
        }
        const bursts = outcome === "one_in_a_million" ? 5 : outcome === "legendary" ? 3 : outcome === "very_rare" ? 1 : 0;
        for (let b = 0; b < bursts; b++) {
          const cx = 20 + Math.random() * 120;
          const cy = 6 + Math.random() * 22;
          const col = ["#ffd23f", "#ff4d6d", "#3ee6ff", "#7cf03d", "#c77dff"][b % 5];
          for (let k = 0; k < 18; k++) {
            const a = (k / 18) * Math.PI * 2;
            s.particles.push({ x: cx, y: cy, vx: Math.cos(a) * (0.5 + Math.random() * 0.6), vy: Math.sin(a) * (0.5 + Math.random() * 0.6), life: 60 + b * 12, color: col });
          }
        }
        if (plan.level >= 0.5 && outcome !== "save") {
          for (let k = 0; k < 30 * plan.level; k++) {
            s.particles.push({ x: Math.random() * W, y: -Math.random() * 20, vx: (Math.random() - 0.5) * 0.3, vy: 0.4 + Math.random() * 0.5, life: 160, color: ["#ffd23f", "#fff6e3", plan.color][k % 3] });
          }
        }
      }
      if (!active && shotNow) state.current.shot = null;

      // particles
      s.particles = s.particles.filter((p) => p.life > 0);
      for (const p of s.particles) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.01; p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kit, demo]);

  return (
    <div className={`relative overflow-hidden border-4 border-edge bg-[#120e2e] ${shake ? "anim-shake" : ""} ${className}`}
      style={{ aspectRatio: `${W} / ${H}` }}>
      <canvas ref={canvas} width={W} height={H} className="block size-full [image-rendering:pixelated]" aria-label="Penalty shootout" role="img" />
      {callout && (
        <div key={callout.id} className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center">
          <span className={`callout ${callout.big ? "text-[clamp(18px,5vw,34px)]" : "text-[clamp(14px,3.6vw,24px)]"}`} style={{ color: callout.color }}>
            <T>{callout.text}</T>
          </span>
        </div>
      )}
    </div>
  );
}
