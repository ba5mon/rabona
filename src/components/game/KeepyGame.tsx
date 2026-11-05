"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { KEEPY, newKeepy, stepKeepy, type KeepyState, type Tap } from "@/lib/keepy";
import { sfx, unlockAudio } from "@/lib/sfx";

/**
 * The Keepy-Uppy playfield: a pixel stadium, a player under the ball, and the ball. Game logic lives in
 * src/lib/keepy.ts and runs at a fixed 60 steps a second; every tap is recorded as [frame, x, y] so the server can
 * replay the run and score it. `onOver` gets the taps when the ball drops.
 */
export function KeepyGame({ day, onOver, runId }: { day: string; onOver: (taps: Tap[], s: KeepyState) => void; runId: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const state = useRef<KeepyState>(newKeepy(day));
  const taps = useRef<Tap[]>([]);
  const queue = useRef<{ x: number; y: number }[]>([]);
  const fx = useRef<{ text: string; color: string; x: number; y: number; t: number }[]>([]);
  const kickAt = useRef(-99);
  const playerX = useRef(KEEPY.W / 2);
  const [touches, setTouches] = useState(0);

  // A fresh run each time runId changes.
  useEffect(() => {
    state.current = newKeepy(day);
    taps.current = []; queue.current = []; fx.current = []; kickAt.current = -99; playerX.current = KEEPY.W / 2;
    setTouches(0);
  }, [day, runId]);

  const toGame = useCallback((clientX: number, clientY: number) => {
    const r = canvas.current!.getBoundingClientRect();
    // Rounded so the numbers sent to the server are exactly the ones the game used.
    return { x: Math.round(((clientX - r.left) / r.width) * KEEPY.W * 100) / 100, y: Math.round(((clientY - r.top) / r.height) * KEEPY.H * 100) / 100 };
  }, []);

  useEffect(() => {
    const c = canvas.current!, ctx = c.getContext("2d")!;
    let raf = 0, last = performance.now(), acc = 0, ended = false;
    // Canvas fonts can't use CSS variables: resolve the pixel font's real family name once.
    const font = getComputedStyle(document.body).getPropertyValue("--font-press-start").trim() || "monospace";
    const resize = () => {
      const w = Math.min(wrap.current!.clientWidth, 440), dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.style.width = `${w}px`; c.style.height = `${w * 1.6}px`;
      c.width = Math.round(w * dpr); c.height = Math.round(w * 1.6 * dpr);
    };
    resize();
    window.addEventListener("resize", resize);

    const frame = (now: number) => {
      acc += Math.min(now - last, 100); // after a pause, don't race to catch up
      last = now;
      const s = state.current, stepMs = 1000 / KEEPY.HZ;
      let steps = 0;
      while (acc >= stepMs && steps < 6 && !s.over) {
        const tap = queue.current.shift();
        if (tap) taps.current.push([s.f, tap.x, tap.y]);
        const before = s.touches;
        for (const e of stepKeepy(s, tap)) {
          if (e.kind === "touch") {
            kickAt.current = s.f;
            sfx.kick(e.perfect ? 0.9 : 0.5);
            if (e.perfect) { sfx.tick(1500 + Math.min(e.combo, 5) * 180, 0.05); fx.current.push({ text: e.combo > 1 ? `PERFECT x${Math.min(e.combo, 5)}` : "PERFECT!", color: "#ffd23f", x: s.x, y: s.y - 12, t: now }); }
          }
          if (e.kind === "gust") fx.current.push({ text: e.wind > 0 ? "WIND →" : "← WIND", color: "#3ee6ff", x: 50, y: 40, t: now });
          if (e.kind === "over") sfx.groan();
        }
        if (s.touches !== before) setTouches(s.touches);
        acc -= stepMs; steps++;
      }
      if (!s.started) acc = 0;
      draw(ctx, c, s, now);
      if (s.over && !ended) { ended = true; setTimeout(() => onOver(taps.current, s), 500); }
      raf = requestAnimationFrame(frame);
    };

    const draw = (g: CanvasRenderingContext2D, cv: HTMLCanvasElement, s: KeepyState, now: number) => {
      const k = cv.width / KEEPY.W, R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x * k), Math.round(y * k), Math.ceil(w * k), Math.ceil(h * k)); };
      // sky, stars, floodlights, crowd
      const sky = g.createLinearGradient(0, 0, 0, cv.height); sky.addColorStop(0, "#0d0a24"); sky.addColorStop(0.55, "#1a1145"); sky.addColorStop(1, "#120e2e");
      g.fillStyle = sky; g.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < 40; i++) { const x = (i * 37) % 100, y = (i * 53) % 60; if ((Math.floor(now / 500) + i) % 6) R(x, y, 0.6, 0.6, i % 3 ? "#8279c4" : "#3ee6ff"); }
      for (const lx of [8, 92]) { R(lx - 0.5, 18, 1, 50, "#2a2263"); R(lx - 5, 12, 10, 6, "#07051a"); for (let i = 0; i < 4; i++) R(lx - 4 + i * 2.2, 13, 1.6, 4, "#fffbe0"); }
      for (let y = 70; y < 98; y += 2) for (let x = (y / 2) % 2; x < 100; x += 2) if (((x * 7 + y * 13) % 5) > 1) R(x, y, 1.2, 1.2, ["#ff4d6d", "#3ee6ff", "#ff5fa2", "#d9d4ff", "#ff9f1c"][(x * 3 + y) % 5]);
      R(0, 98, 100, 2, "#07051a");
      for (let y = 100; y < KEEPY.H; y += 6) R(0, y, 100, 6, Math.floor(y / 6) % 2 ? "#2f9e2a" : "#3aae30");
      R(0, KEEPY.GROUND, 100, 0.6, "#e8ffe0");
      // the player, drifting under the ball, kicking on each touch
      playerX.current += (Math.min(90, Math.max(10, s.x)) - playerX.current) * 0.12;
      const px = playerX.current, kicking = s.f - kickAt.current < 8;
      R(px - 3, KEEPY.GROUND - 22, 6, 9, "#ffd23f"); R(px - 2.5, KEEPY.GROUND - 27, 5, 5, "#e0a77e"); R(px - 2.5, KEEPY.GROUND - 27, 5, 1.6, "#2a1a10");
      R(px - 3, KEEPY.GROUND - 13, 6, 3, "#07051a");
      R(px - 2.6, KEEPY.GROUND - 10, 1.8, 10, "#ffd23f");
      if (kicking) R(px + 0.8, KEEPY.GROUND - 13, 5, 1.8, "#ffd23f"); else R(px + 0.8, KEEPY.GROUND - 10, 1.8, 10, "#ffd23f");
      R(px - 5, KEEPY.GROUND - 21, 2, 7, "#ffd23f"); R(px + 3, KEEPY.GROUND - 21, 2, 7, "#ffd23f");
      // shadow + ball
      const sh = Math.max(1, 6 - (KEEPY.GROUND - s.y) / 25);
      g.fillStyle = "rgba(7,5,26,.45)"; g.fillRect(Math.round((s.x - sh) * k), Math.round((KEEPY.GROUND - 0.6) * k), Math.round(sh * 2 * k), Math.max(2, Math.round(1.2 * k)));
      g.fillStyle = "#07051a"; g.beginPath(); g.arc(s.x * k, s.y * k, (KEEPY.R + 0.6) * k, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(s.x * k, s.y * k, KEEPY.R * k, 0, Math.PI * 2); g.fill();
      const spin = Math.floor(s.f / 4) % 2;
      R(s.x - 1.2 + spin, s.y - 1.2, 2.4, 2.4, "#07051a"); R(s.x - 4 + spin * 2, s.y + 1.5, 1.6, 1.6, "#07051a"); R(s.x + 2.4 - spin, s.y - 3.6, 1.6, 1.6, "#07051a");
      // wind arrow
      if (Math.abs(s.wind) > 8) { const n = Math.min(3, Math.ceil(Math.abs(s.wind) / 30)); g.fillStyle = "#3ee6ff"; g.font = `${Math.round(5 * k)}px ${font}`; g.textAlign = "center"; g.fillText((s.wind > 0 ? "»" : "«").repeat(n), 50 * k, 30 * k); }
      // pop-up texts
      fx.current = fx.current.filter((f) => now - f.t < 900);
      for (const f of fx.current) { const a = 1 - (now - f.t) / 900; g.globalAlpha = a; g.fillStyle = f.color; g.font = `${Math.round(4 * k)}px ${font}`; g.textAlign = "center"; g.fillText(f.text, Math.min(85, Math.max(15, f.x)) * k, (f.y - (1 - a) * 8) * k); g.globalAlpha = 1; }
      if (!s.started) { g.fillStyle = "#ffffff"; g.font = `${Math.round(4.5 * k)}px ${font}`; g.textAlign = "center"; if (Math.floor(now / 450) % 2) g.fillText("TAP THE BALL!", 50 * k, 62 * k); }
    };

    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [day, runId, onOver]);

  const press = (e: React.PointerEvent) => {
    e.preventDefault();
    unlockAudio();
    if (state.current.over) return;
    queue.current.push(toGame(e.clientX, e.clientY));
  };

  return (
    <div ref={wrap} className="relative mx-auto w-full max-w-[440px] select-none">
      <canvas ref={canvas} onPointerDown={press} className="block touch-none border-4 border-edge [image-rendering:pixelated]" aria-label="Keepy-Uppy: tap the ball to keep it up" />
      <div className="pointer-events-none absolute inset-x-0 top-3 text-center">
        <span className="scoreboard text-6xl text-chalk" style={{ textShadow: "4px 4px 0 #07051a" }}>{touches}</span>
      </div>
    </div>
  );
}
