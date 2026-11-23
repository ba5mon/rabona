"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { KEEPY, inReach, newKeepy, stepKeepy, type KeepyState, type Tap } from "@/lib/keepy";
import { sfx, unlockAudio } from "@/lib/sfx";
import { useT } from "@/components/I18n";

/**
 * The Keepy-Uppy playfield: a pixel stadium, the player running after the ball, and the ball. Game logic lives in
 * src/lib/keepy.ts (including where the player is and the kick zone) and runs at a fixed 60 steps a second; every tap
 * is recorded as [frame, x, y] so the server can replay the run and score it. `onOver` gets the taps when the ball
 * drops. A button in the corner switches full screen on and off; `overlay` (the end-of-run panel) is drawn over the
 * canvas inside the same box, so it shows in full screen too.
 */
export function KeepyGame({ day, onOver, runId, overlay }: {
  day: string; onOver: (taps: Tap[], s: KeepyState) => void; runId: number;
  /** Shown over the canvas (the end-of-run panel), so it stays visible in full screen too. */
  overlay?: React.ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // The words drawn on the canvas, in the player's language (a ref: the draw loop is set up once).
  const tr = useT();
  const trRef = useRef(tr);
  trRef.current = tr;
  const wrap = useRef<HTMLDivElement>(null);
  const state = useRef<KeepyState>(newKeepy(day));
  const taps = useRef<Tap[]>([]);
  const queue = useRef<{ x: number; y: number }[]>([]);
  const fx = useRef<{ text: string; color: string; x: number; y: number; t: number }[]>([]);
  const kickAt = useRef(-99);
  const [touches, setTouches] = useState(0);
  // Full screen: the browser's real full screen where it exists (Android, desktop, iPad); iPhone Safari only allows
  // it for videos, so there the game instead covers the whole window. Either way the canvas grows to fit.
  const [full, setFull] = useState(false);
  const fullRef = useRef(false);

  // A fresh run each time runId changes.
  useEffect(() => {
    state.current = newKeepy(day);
    taps.current = []; queue.current = []; fx.current = []; kickAt.current = -99;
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
    const font = [getComputedStyle(document.body).getPropertyValue("--font-arabic").trim(), getComputedStyle(document.body).getPropertyValue("--font-accents").trim(), getComputedStyle(document.body).getPropertyValue("--font-press-start").trim()].filter(Boolean).join(", ").trim() || "monospace";
    // Phone browsers change the window's height while you scroll (the address bar slides away and back). Resizing the
    // game on that made it grow and shrink under the finger, so the page and its bottom menu jumped. Outside full
    // screen the height is read once and again only when the width changes (rotating the phone, resizing a window).
    let baseW = window.innerWidth, baseH = window.innerHeight;
    const resize = () => {
      if (!fullRef.current && !wrap.current) return; // the game's box is gone (leaving the page): nothing to size (RABONA-N)
      if (window.innerWidth !== baseW) { baseW = window.innerWidth; baseH = window.innerHeight; }
      // As wide as the column, but never taller than the screen minus the header, title and bottom menu. In full
      // screen: as big as the screen allows at the game's 1:1.6 shape (minus the 4 px border on each side).
      const w = fullRef.current
        ? Math.max(240, Math.min(window.innerWidth - 8, (window.innerHeight - 8) / 1.6))
        : Math.min(wrap.current?.clientWidth ?? 440, 440, Math.max(240, (baseH - 330) / 1.6));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      if (c.style.width === `${w}px` && c.width === Math.round(w * dpr)) return; // unchanged: leave the canvas alone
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
            if (e.perfect) { sfx.tick(1500 + Math.min(e.combo, 5) * 180, 0.05); fx.current.push({ text: e.combo > 1 ? trRef.current("PERFECT x{n}", { n: Math.min(e.combo, 5) }) : trRef.current("PERFECT!"), color: "#ffd23f", x: s.x, y: s.y - 12, t: now }); }
          }
          if (e.kind === "whiff") {
            kickAt.current = s.f;                                   // the player swings at thin air
            sfx.tick(320, 0.04);
            fx.current.push({ text: trRef.current(e.reason === "high" ? "TOO HIGH!" : "OUT OF REACH!"), color: "#d9d4ff", x: s.px, y: KEEPY.HEAD_Y - 6, t: now });
          }
          if (e.kind === "gust") fx.current.push({ text: trRef.current(e.wind > 0 ? "WIND →" : "← WIND"), color: "#3ee6ff", x: 50, y: 40, t: now });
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
      // the kick zone on the grass: a faint band a leg's reach either side of the kicking foot, brighter when the
      // ball is low enough and close enough to play
      const live = inReach(s) && !s.over;
      g.fillStyle = live ? "rgba(255,210,63,.55)" : "rgba(232,255,224,.24)";
      g.fillRect(Math.round((s.px - KEEPY.REACH) * k), Math.round((KEEPY.GROUND + 0.6) * k), Math.round(KEEPY.REACH * 2 * k), Math.max(3, Math.round(3 * k)));
      // the player, where the game logic has them (the right boot is the kicking foot; the body stands to its left)
      drawPlayer(g, k, s.px - KEEPY.FOOT_OFFSET, KEEPY.GROUND, s.f - kickAt.current < 9);
      // shadow + ball
      const sh = Math.max(1.2, 4 - (KEEPY.GROUND - s.y) / 30);
      g.fillStyle = "rgba(7,5,26,.45)"; g.fillRect(Math.round((s.x - sh) * k), Math.round((KEEPY.GROUND - 0.5) * k), Math.round(sh * 2 * k), Math.max(2, Math.round(1 * k)));
      drawBall(g, k, s.x, s.y, Math.floor(s.f / 5) % 2);
      // wind arrow
      if (Math.abs(s.wind) > 8) { const n = Math.min(3, Math.ceil(Math.abs(s.wind) / 30)); g.fillStyle = "#3ee6ff"; g.font = `${Math.round(5 * k)}px ${font}`; g.textAlign = "center"; g.fillText((s.wind > 0 ? "»" : "«").repeat(n), 50 * k, 30 * k); }
      // pop-up texts
      fx.current = fx.current.filter((f) => now - f.t < 900);
      for (const f of fx.current) { const a = 1 - (now - f.t) / 900; g.globalAlpha = a; g.fillStyle = f.color; g.font = `${Math.round(4 * k)}px ${font}`; g.textAlign = "center"; g.fillText(f.text, Math.min(85, Math.max(15, f.x)) * k, (f.y - (1 - a) * 8) * k); g.globalAlpha = 1; }
      if (!s.started) { g.fillStyle = "#ffffff"; g.font = `${Math.round(4.5 * k)}px ${font}`; g.textAlign = "center"; if (Math.floor(now / 450) % 2) g.fillText(trRef.current("TAP THE BALL!"), 50 * k, 62 * k); }
    };

    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [day, runId, onOver]);

  // Keep the canvas size in step with full screen, lock the page behind it, and let Esc leave the window mode.
  useEffect(() => {
    fullRef.current = full;
    window.dispatchEvent(new Event("resize"));
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    // Leaving the browser's own full screen (Esc, back gesture) leaves ours too.
    const onChange = () => { if (!fullscreenElement()) setFull(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, [full]);

  const toggleFull = async () => {
    unlockAudio();
    if (full) {
      setFull(false);
      if (fullscreenElement()) await exitFullscreen().catch(() => {});
      return;
    }
    setFull(true);
    await requestFullscreen(wrap.current!).catch(() => {}); // not available (iPhone): the window mode is enough
  };

  const press = (e: React.PointerEvent) => {
    e.preventDefault();
    unlockAudio();
    if (state.current.over) return;
    queue.current.push(toGame(e.clientX, e.clientY));
  };

  return (
    <div
      ref={wrap}
      className={full
        ? "fixed inset-0 z-[100] flex select-none items-center justify-center bg-[#07051a] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
        : "relative mx-auto w-full max-w-[440px] select-none"}
    >
      <div className="relative mx-auto w-fit">
        <canvas ref={canvas} onPointerDown={press} className="mx-auto block touch-none border-4 border-edge [image-rendering:pixelated]" aria-label="Keepy-Uppy: tap the ball to keep it up" />
        <div className="pointer-events-none absolute inset-x-0 top-3 text-center">
          <span className="scoreboard text-6xl text-chalk" style={{ textShadow: "4px 4px 0 #07051a" }}>{touches}</span>
        </div>
        <button
          type="button"
          onClick={toggleFull}
          className="absolute right-2 top-2 z-20 grid size-10 place-items-center border-4 border-edge bg-[#0b0822]/80 text-chalk hover:text-gold"
          aria-label={tr(full ? "Exit full screen" : "Full screen")}
          title={tr(full ? "Exit full screen" : "Full screen")}
        >
          <FullIcon exit={full} />
        </button>
        {overlay}
      </div>
      {full && <div className="crt-lines" aria-hidden />}
    </div>
  );
}

// ---------------- full screen ----------------
// The standard API, with Safari's prefixed one for iPad (iPhone Safari has neither for a page element).
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
function fullscreenElement() { const d = document as FsDoc; return d.fullscreenElement ?? d.webkitFullscreenElement ?? null; }
function requestFullscreen(el: HTMLElement): Promise<void> {
  const e = el as FsEl;
  if (e.requestFullscreen) return e.requestFullscreen({ navigationUI: "hide" });
  if (e.webkitRequestFullscreen) return Promise.resolve(e.webkitRequestFullscreen());
  return Promise.reject(new Error("no fullscreen"));
}
function exitFullscreen(): Promise<void> {
  const d = document as FsDoc;
  if (d.exitFullscreen) return d.exitFullscreen();
  if (d.webkitExitFullscreen) return Promise.resolve(d.webkitExitFullscreen());
  return Promise.resolve();
}

/** Pixel corner brackets: pointing out to enter full screen, in to leave it. */
function FullIcon({ exit }: { exit: boolean }) {
  const corners = exit
    ? ["M5 1v4H1", "M11 1v4h4", "M5 15v-4H1", "M11 15v-4h4"]
    : ["M1 5V1h4", "M15 5V1h-4", "M1 11v4h4", "M15 11v4h-4"];
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" shapeRendering="crispEdges" aria-hidden>
      {corners.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

// ---------------- sprites ----------------
// A classic pixel football, 9×9, two rolling frames: O outline, W white, B black patches, H shade.
const BALL = [
  ["..OOOOO..", ".OWWBWWO.", "OWWBBBWWO", "OBWWBWWBO", "OBBWWWBBO", "OWWWWWWHO", "OWWBWBWHO", ".OWBBBHO.", "..OOOOO.."],
  ["..OOOOO..", ".OWBBBWO.", "OWWBWBWWO", "OWWWWWWWO", "OBBWWWBBO", "OBWWBWWBO", "OWWBBBWHO", ".OWWBWHO.", "..OOOOO.."],
];
const BALL_COL: Record<string, string> = { O: "#07051a", W: "#ffffff", B: "#1d1838", H: "#c9c3ea" };

function drawBall(g: CanvasRenderingContext2D, k: number, x: number, y: number, frame: number) {
  const d = KEEPY.R * 2, cell = d / 9;
  BALL[frame].forEach((row, j) => [...row].forEach((c, i) => {
    const col = BALL_COL[c]; if (!col) return;
    g.fillStyle = col;
    g.fillRect(Math.round((x - KEEPY.R + i * cell) * k), Math.round((y - KEEPY.R + j * cell) * k), Math.ceil(cell * k), Math.ceil(cell * k));
  }));
}

/**
 * The player in RABONA's gold kit, drawn from pixel blocks (1 block = 1.45 game units) with an ink outline, feet on
 * the grass at (x, ground). `kicking` lifts the right leg into a volley.
 */
function drawPlayer(g: CanvasRenderingContext2D, k: number, x: number, ground: number, kicking: boolean) {
  const u = 1.45;
  const parts: [number, number, number, number, string][] = [];   // [col, row, w, h, colour], row 0 = top of the head
  const add = (c: number, r: number, w: number, h: number, col: string) => parts.push([c, r, w, h, col]);
  add(-2, 0, 4, 1, "#2a1a10"); add(-2, 1, 4, 3, "#e0a77e"); add(-2, 1, 1, 1, "#2a1a10"); add(1, 1, 1, 1, "#2a1a10");  // hair, face
  add(-1, 2, 1, 1, "#07051a"); add(1, 2, 1, 1, "#07051a");                                                              // eyes
  add(-1, 4, 2, 1, "#e0a77e");                                                                                          // neck
  add(-3, 5, 6, 6, "#ffd23f"); add(-3, 5, 6, 1, "#c98f1a"); add(-1, 7, 2, 2, "#07051a");                                // shirt, collar, number
  add(-5, 5, 2, 5, "#ffd23f"); add(3, 5, 2, 5, "#ffd23f"); add(-5, 10, 2, 1, "#e0a77e"); add(3, 10, 2, 1, "#e0a77e");     // arms, hands
  add(-3, 11, 6, 3, "#07051a");                                                                                         // shorts
  add(-3, 14, 2, 3, "#e0a77e"); add(-3, 17, 2, 3, "#ffd23f"); add(-3, 20, 2, 1, "#ffffff"); add(-4, 21, 3, 1, "#07051a"); // left leg, sock, boot
  if (kicking) { add(1, 13, 4, 2, "#e0a77e"); add(5, 13, 2, 2, "#ffd23f"); add(7, 13, 2, 2, "#07051a"); }              // right leg volleying
  else { add(1, 14, 2, 3, "#e0a77e"); add(1, 17, 2, 3, "#ffd23f"); add(1, 20, 2, 1, "#ffffff"); add(1, 21, 3, 1, "#07051a"); }
  const top = ground - 22 * u;
  const px = (c: number) => Math.round((x + c * u) * k), py = (r: number) => Math.round((top + r * u) * k), sz = (n: number) => Math.ceil(n * u * k);
  const o = Math.max(1, Math.round(0.45 * k));
  g.fillStyle = "#07051a";
  for (const [c, r, w, h] of parts) g.fillRect(px(c) - o, py(r) - o, sz(w) + 2 * o, sz(h) + 2 * o);  // outline pass
  for (const [c, r, w, h, col] of parts) { g.fillStyle = col; g.fillRect(px(c), py(r), sz(w), sz(h)); }
}

