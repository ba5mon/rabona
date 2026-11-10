/**
 * DAILY GOLAZO's pitch: a low-resolution stadium in perspective, seen from behind your player, with pixel sprites
 * sized smoothly by distance (they grow steadily as they come nearer, no jumps between sizes). The world is in
 * metres: x across, z toward the goal (negative), y up; halfway line z = 0, goal line z = −52.5.
 * `createScene(canvas)` draws one `SceneState` per frame; the moves themselves are worked out in engine.ts.
 */

export const GOAL_Z = -52.5, POST_X = 3.66, BAR_Y = 2.44;
const BOARD_Z = -56.5, STAND_Z = -60;
export const DEF = [{ x: 3, z: -4 }, { x: -3, z: -13 }, { x: 3, z: -22 }, { x: -2, z: -31 }, { x: 2.5, z: -39 }];
export const START = { x: 0, z: 5 }, SHOT = { x: -0.5, z: -44 };
/** Where you wait for question i: beside and in front of defender i (i = 5: the shooting spot). */
export const spot = (i: number) => (i < 5 ? { x: DEF[i].x + (i % 2 ? 1.6 : -1.6), z: DEF[i].z + 5.5 } : SHOT);
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export const C = {
  ink: "#07051a", g1: "#2f9e2a", g2: "#3aae30", line: "#e8ffe0", pole: "#2a2263", lamp: "#fffbe0", net: "#d9d4ff",
  crowd: ["#ff4d6d", "#3ee6ff", "#ff5fa2", "#d9d4ff", "#ff9f1c"],
};
export interface Kit { hair: string; skin: string; shirt: string; collar: string; num: string; shorts: string; sock: string; hand: string }
export const KITS: Record<"hero" | "def" | "keep", Kit> = {
  hero: { hair: "#2a1a10", skin: "#e0a77e", shirt: "#ffd23f", collar: "#c98f1a", num: "#07051a", shorts: "#07051a", sock: "#ffd23f", hand: "#e0a77e" },
  def: { hair: "#120a06", skin: "#b9784f", shirt: "#ff4d6d", collar: "#c4344f", num: "#07051a", shorts: "#07051a", sock: "#ff4d6d", hand: "#b9784f" },
  keep: { hair: "#2a1a10", skin: "#e0a77e", shirt: "#3ee6ff", collar: "#1fa6c4", num: "#07051a", shorts: "#07051a", sock: "#3ee6ff", hand: "#fff6e3" },
};

/** One frame of the pitch: where everyone and the ball are, and what the camera does. */
export interface Body { x: number; z: number; y?: number }
export interface SceneState {
  t: number; dt: number;
  player: Body & { run?: number; pose?: HeroPose; kickT?: number | null };
  ball: Body | null; ballSpin: number;
  cam: "follow" | "shot"; ripple: number; marker: boolean; confetti: boolean; roar: boolean;
  dust: { x: number; z: number; age: number }[];
  defs: Defender[];
  keeper: { x: number; y?: number; ready?: boolean; lie?: number; lieT?: number };
}
export interface Defender { x: number; z: number; ready?: boolean; pose?: "slide" | null; dir?: number }
export type HeroPose = "stand" | "runA" | "runB" | "kick" | "strike" | "jump" | "stumble" | "sit";

// ---------- sprites: blocks [col, row, w, h, colour], row 0 = top of the head, 22 rows to the feet ----------
type Part = [number, number, number, number, string];
type Leg = "down" | "up" | "short";
function legs(k: Kit, l: Leg, r: Leg): Part[] {   // "up": foot lifted behind (sole showing); "short": swung forward, out of sight
  const p: Part[] = [];
  for (const [c, s] of [[-3, l], [1, r]] as [number, Leg][]) {
    if (s === "up") p.push([c, 14, 2, 2, k.skin], [c, 16, 2, 2, k.sock], [c, 18, 2, 1, "#ffffff"], [c, 19, 2, 1, "#c9c3ea"]);
    else if (s === "short") p.push([c, 14, 2, 2, k.skin], [c, 16, 2, 1, k.sock]);
    else p.push([c, 14, 2, 3, k.skin], [c, 17, 2, 3, k.sock], [c, 20, 2, 1, "#ffffff"], [c, 21, 2, 1, C.ink]);
  }
  return p;
}
const HERO_LEGS: Record<HeroPose, [Leg, Leg]> = {
  stand: ["down", "down"], runA: ["up", "down"], runB: ["down", "up"], kick: ["down", "up"], strike: ["down", "short"],
  jump: ["up", "up"], stumble: ["down", "short"], sit: ["down", "down"],
};
/** Your player, seen from behind: the 10 on the shirt. */
function back(k: Kit, pose: HeroPose): Part[] {
  if (pose === "sit") return [   // tackled: sitting on the grass, legs out in front, hands down behind him
    [-2, 7, 4, 4, k.hair], [-3, 9, 1, 1, k.skin], [2, 9, 1, 1, k.skin], [-1, 11, 2, 1, k.skin],
    [-3, 12, 6, 6, k.shirt], [-3, 12, 6, 1, k.collar], [-2, 13, 1, 4, k.num], [0, 13, 1, 4, k.num], [1, 13, 1, 4, k.num], [0, 13, 2, 1, k.num], [0, 16, 2, 1, k.num],
    [-6, 14, 2, 5, k.shirt], [-7, 19, 3, 1, k.hand], [4, 14, 2, 5, k.shirt], [4, 19, 3, 1, k.hand],
    [-4, 18, 8, 3, k.shorts], [-3, 21, 2, 1, "#ffffff"], [1, 21, 2, 1, "#ffffff"]];
  const p: Part[] = [[-2, 0, 4, 4, k.hair], [-3, 2, 1, 1, k.skin], [2, 2, 1, 1, k.skin], [-1, 4, 2, 1, k.skin],
    [-3, 5, 6, 6, k.shirt], [-3, 5, 6, 1, k.collar], [-2, 6, 1, 4, k.num], [0, 6, 2, 1, k.num], [0, 9, 2, 1, k.num], [0, 6, 1, 4, k.num], [1, 6, 1, 4, k.num],
    [-3, 11, 6, 3, k.shorts]];
  if (pose === "kick" || pose === "strike") p.push([-6, 5, 3, 2, k.shirt], [-7, 6, 2, 2, k.hand], [3, 5, 3, 2, k.shirt], [5, 6, 2, 2, k.hand]);
  else if (pose === "jump") p.push([-6, 3, 3, 2, k.shirt], [-7, 2, 2, 2, k.hand], [3, 3, 3, 2, k.shirt], [5, 2, 2, 2, k.hand]);       // arms up for balance
  else if (pose === "stumble") p.push([-5, 1, 2, 5, k.shirt], [-5, 0, 2, 1, k.hand], [3, 6, 4, 2, k.shirt], [6, 7, 2, 2, k.hand]);   // flailing
  else if (pose === "runA") p.push([-5, 5, 2, 4, k.shirt], [-5, 9, 2, 1, k.hand], [3, 5, 2, 5, k.shirt], [3, 10, 2, 1, k.hand]);
  else if (pose === "runB") p.push([-5, 5, 2, 5, k.shirt], [-5, 10, 2, 1, k.hand], [3, 5, 2, 4, k.shirt], [3, 9, 2, 1, k.hand]);
  else p.push([-5, 5, 2, 5, k.shirt], [-5, 10, 2, 1, k.hand], [3, 5, 2, 5, k.shirt], [3, 10, 2, 1, k.hand]);
  return p.concat(legs(k, ...HERO_LEGS[pose]));
}
/** A defender or the keeper, facing you. "slide": a sliding tackle across the grass toward dir (1 = to your right). */
function front(k: Kit, pose: "slide" | "dive" | "readyA" | "readyB" | "stand", dir = 1): Part[] {
  if (pose === "slide") {
    const P: Part[] = [
      [-1, 9, 4, 1, k.hair], [-1, 10, 4, 3, k.skin], [0, 11, 1, 1, C.ink], [2, 11, 1, 1, C.ink],     // head, low
      [-2, 13, 6, 4, k.shirt], [-2, 13, 6, 1, k.collar],                                           // body, leaning back
      [-6, 15, 4, 2, k.shirt], [-8, 17, 3, 2, k.hand],                                             // arm down behind, on the grass
      [-2, 17, 5, 2, k.shorts],
      [3, 18, 4, 2, k.skin], [7, 19, 5, 2, k.sock], [12, 19, 3, 2, "#ffffff"], [12, 21, 3, 1, C.ink], // the tackling leg, flat out
      [-1, 19, 3, 2, k.skin], [-2, 21, 4, 1, k.sock]];                                             // the other leg, tucked
    return dir > 0 ? P : P.map(([c, r, w, h, col]) => [-c - w + 1, r, w, h, col] as Part);
  }
  const p: Part[] = [[-2, 0, 4, 1, k.hair], [-2, 1, 4, 3, k.skin], [-2, 1, 1, 1, k.hair], [1, 1, 1, 1, k.hair], [-1, 2, 1, 1, C.ink], [1, 2, 1, 1, C.ink], [-1, 4, 2, 1, k.skin],
    [-3, 5, 6, 6, k.shirt], [-3, 5, 6, 1, k.collar], [-3, 11, 6, 3, k.shorts]];
  if (pose === "dive") p.push([-4, -3, 2, 8, k.shirt], [-4, -4, 2, 1, k.hand], [2, -3, 2, 8, k.shirt], [2, -4, 2, 1, k.hand]);
  else if (pose === "readyA" || pose === "readyB") p.push([-6, 6, 3, 2, k.shirt], [-7, 8, 2, 2, k.hand], [3, 6, 3, 2, k.shirt], [5, 8, 2, 2, k.hand]);
  else p.push([-5, 5, 2, 5, k.shirt], [-5, 10, 2, 1, k.hand], [3, 5, 2, 5, k.shirt], [3, 10, 2, 1, k.hand]);
  for (const c of pose === "readyA" ? [-4, 2] : [-3, 1]) p.push([c, 14, 2, 3, k.skin], [c, 17, 2, 3, k.sock], [c, 20, 2, 1, "#ffffff"], [c, 21, 2, 1, C.ink]);
  return p;
}
/** Only the keeper's dive lies flat: the dive sprite turned a quarter. */
const lying = (parts: Part[], dir: number): Part[] => parts.map(([c, r, w, h, col]) => [dir > 0 ? 22 - r - h - 11 : r - 11, c + 1, h, w, col]);
const BALL = [
  ["..OOOOO..", ".OWWBWWO.", "OWWBBBWWO", "OBWWBWWBO", "OBBWWWBBO", "OWWWWWWHO", "OWWBWBWHO", ".OWBBBHO.", "..OOOOO.."],
  ["..OOOOO..", ".OWBBBWO.", "OWWBWBWWO", "OWWWWWWWO", "OBBWWWBBO", "OBWWBWWBO", "OWWBBBWHO", ".OWWBWHO.", "..OOOOO.."],
];
const BALL_COL: Record<string, string> = { O: "#07051a", W: "#ffffff", B: "#1d1838", H: "#c9c3ea" };

const hexRGB = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const G1 = hexRGB(C.g1), G2 = hexRGB(C.g2), LN = hexRGB(C.line), OUT = hexRGB("#26861f");
/** The colour of the grass (or a line) at a point of the pitch; L is how thick a line looks at that distance. */
function groundRGB(x: number, z: number, L: number) {
  const ax = Math.abs(x), near = (v: number, c: number) => Math.abs(v - c) < L;
  if (z <= 20 && z >= GOAL_Z - L && ax <= 34 + L) {
    if (near(ax, 34) || near(z, GOAL_Z) || near(z, 0)) return LN;
    if (z <= -36 + L && ((near(ax, 20.16) && z >= GOAL_Z) || (near(z, -36) && ax <= 20.16))) return LN;
    if (z <= -47 + L && ((near(ax, 9.16) && z >= GOAL_Z) || (near(z, -47) && ax <= 9.16))) return LN;
    const r = Math.hypot(x, z), r2 = Math.hypot(x, z + 41.5);
    if (near(r, 9.15) || r < 0.12 + L || r2 < 0.12 + L || (z > -36 && near(r2, 9.15))) return LN;
  }
  if (ax > 34 + L || z < GOAL_Z - L) return OUT;
  return (Math.floor(z / 4) & 1) ? G1 : G2;
}
// One sprite cell per 1.85/22 m of height, scaled smoothly with distance. Quarter steps keep the edges crisp.
const blockSize = (P: { s: number }) => Math.max(0.35, Math.round(((1.85 / 22) * P.s) * 4) / 4);

/** The pitch drawn into `canvas` at a fixed low resolution (132 pixels wide; the height follows the canvas's shape). */
export function createScene(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d")!;
  let NW = 132, NH = 100, img: ImageData | null = null;
  const cam = { x: 0, z: 12, h: 2.6, snap: true };
  function fit() {
    const r = canvas.getBoundingClientRect(), w = Math.max(60, r.width), h = Math.max(60, r.height);
    NW = 132; NH = Math.max(80, Math.min(200, Math.round(NW * h / w)));
    if (canvas.width !== NW || canvas.height !== NH || !img) { canvas.width = NW; canvas.height = NH; img = g.createImageData(NW, NH); }
  }
  const ro = new ResizeObserver(fit);
  ro.observe(canvas); fit();

  const proj = (x: number, y: number, z: number, f: number, hz: number) => {
    const d = cam.z - z; if (d < 0.35) return null;
    return { sx: NW / 2 + (x - cam.x) * f / d, sy: hz + (cam.h - y) * f / d, s: f / d, d };
  };
  const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const line = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; g.fillStyle = col;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1)), 1, 1);
  };
  function drawParts(parts: Part[], cx: number, ground: number, s: number, rows = 22, lift = 0) {
    if (s <= 0) return;
    const top = ground - rows * s - lift;
    const X = (c: number) => Math.round(cx + c * s), Y = (r: number) => Math.round(top + r * s);
    const box = (c: number, r: number, w: number, h: number) => [X(c), Y(r), Math.max(1, X(c + w) - X(c)), Math.max(1, Y(r + h) - Y(r))];
    if (s >= 0.7) { g.fillStyle = C.ink; for (const [c, r, w, h] of parts) { const [x, y, ww, hh] = box(c, r, w, h); g.fillRect(x - 1, y - 1, ww + 2, hh + 2); } }
    for (const [c, r, w, h, col] of parts) { const [x, y, ww, hh] = box(c, r, w, h); g.fillStyle = col; g.fillRect(x, y, ww, hh); }
  }
  function drawBall(cx: number, bottom: number, cell: number, frame: number) {
    BALL[frame].forEach((row, j) => [...row].forEach((ch, i) => {
      const col = BALL_COL[ch]; if (!col) return;
      g.fillStyle = col; g.fillRect(Math.round(cx - 4.5 * cell + i * cell), Math.round(bottom - 9 * cell + j * cell), Math.ceil(cell), Math.ceil(cell));
    }));
  }

  function draw(st: SceneState) {
    if (!img) return;
    const now = st.t * 1000, p = st.player;
    const want = st.cam === "shot" ? { x: SHOT.x + 0.6, z: SHOT.z + 9, h: 3 } : { x: p.x * 0.7, z: p.z + 6.5, h: 2.7 };
    const k = cam.snap ? 1 : 1 - Math.exp(-st.dt * (st.cam === "shot" ? 4 : 10)); cam.snap = false;
    cam.x += (want.x - cam.x) * k; cam.h += (want.h - cam.h) * k;
    cam.z = st.cam === "shot" ? cam.z + (want.z - cam.z) * k : want.z;   // a fixed distance behind you while you run: you never change size
    const f = NW * 1.05, hz = Math.round(NH * 0.42), cx = NW / 2, D = img.data;
    for (let sy = hz; sy < NH; sy++) {
      const dist = cam.h * f / (sy + 0.5 - hz), z = cam.z - dist, L = Math.max(0.09, dist / f * 0.5);
      for (let sx = 0; sx < NW; sx++) { const c = groundRGB(cam.x + (sx + 0.5 - cx) / f * dist, z, L), i = (sy * NW + sx) << 2; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; }
    }
    g.putImageData(img, 0, 0, 0, hz, NW, NH - hz);
    const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, "#0d0a24"); sky.addColorStop(0.7, "#1a1145"); sky.addColorStop(1, "#120e2e");
    g.fillStyle = sky; g.fillRect(0, 0, NW, hz);
    for (let i = 0; i < 26; i++) { const x = (i * 37) % NW, y = (i * 53) % Math.max(4, hz - 14); if ((Math.floor(now / 500) + i) % 6) R(x, y, 1, 1, i % 3 ? "#8279c4" : "#3ee6ff"); }
    const crowdTop = proj(0, 9, STAND_Z, f, hz), boardTop = proj(0, 0.9, BOARD_Z, f, hz), boardBot = proj(0, 0, BOARD_Z, f, hz);
    const ct = crowdTop ? Math.round(crowdTop.sy) : hz - 12, bt = Math.round(boardTop?.sy ?? hz), bb = Math.round(boardBot?.sy ?? hz);
    for (const lx of [0.07, 0.93]) { const x = NW * lx; R(x - 1, ct - 22, 2, 30, C.pole); R(x - 6, ct - 28, 12, 7, C.ink); for (let i = 0; i < 4; i++) R(x - 5 + i * 3, ct - 27, 2, 5, Math.floor(now / 1000 + i) % 7 ? C.lamp : "#d9cf9a"); }
    g.fillStyle = "#120e2e"; g.fillRect(0, ct, NW, bt - ct);
    for (let y = ct + 1; y < bt - 1; y += 2) for (let x = (y >> 1) % 2; x < NW; x += 2) {
      if (((x * 7 + y * 13) % 5) <= 1) continue;
      const jump = st.roar && ((x * 3 + y) % 4 === 0) && Math.floor(now / 160) % 2;
      R(x, y - (jump ? 1 : 0), 1, 1, C.crowd[(x * 3 + y) % 5]);
    }
    R(0, bt, NW, bb - bt + 1, C.ink);
    for (let x = 2; x < NW; x += 22) R(x, bt + Math.max(1, (bb - bt) / 3), Math.min(14, NW - x - 2), Math.max(1, (bb - bt) / 3), ["#7cf03d", "#ffd23f", "#3ee6ff"][(x / 22 | 0) % 3]);
    const netBack = GOAL_Z - 2 - st.ripple;
    g.globalAlpha = 0.55;
    for (let x = -POST_X; x <= POST_X + 0.01; x += 0.6) { const a = proj(x, 0, netBack, f, hz), b = proj(x, BAR_Y, netBack, f, hz), c2 = proj(x, BAR_Y, GOAL_Z, f, hz); if (a && b) line(a.sx, a.sy, b.sx, b.sy, C.net); if (b && c2) line(b.sx, b.sy, c2.sx, c2.sy, C.net); }
    for (let y = 0; y <= BAR_Y + 0.01; y += 0.6) { const a = proj(-POST_X, y, netBack, f, hz), b = proj(POST_X, y, netBack, f, hz); if (a && b) line(a.sx, a.sy, b.sx, b.sy, C.net); }
    g.globalAlpha = 1;
    const pw = (P: { s: number }) => Math.max(1, Math.round(0.14 * P.s));
    for (const sx of [-POST_X, POST_X]) { const a = proj(sx, 0, GOAL_Z, f, hz), b = proj(sx, BAR_Y, GOAL_Z, f, hz); if (a && b) R(a.sx - pw(a) / 2, b.sy, pw(a), a.sy - b.sy, "#ffffff"); }
    { const a = proj(-POST_X, BAR_Y, GOAL_Z, f, hz), b = proj(POST_X, BAR_Y, GOAL_Z, f, hz); if (a && b) R(a.sx - pw(a) / 2, a.sy - pw(a), b.sx - a.sx + pw(a), pw(a), "#ffffff"); }

    // players, ball and dust, far to near
    const things: { z: number; draw: () => void }[] = [];
    const step = (ms: number) => Math.floor(now / ms);
    const put = (x: number, z: number, y: number, partsFor: () => Part[], rows = 22, shadowW = 8) => things.push({ z, draw: () => {
      const P = proj(x, y, z, f, hz), G = proj(x, 0, z, f, hz); if (!P || !G || G.d < cam.z - p.z - 1.2) return;
      const s = blockSize(G);
      g.fillStyle = "rgba(7,5,26,.45)"; g.fillRect(Math.round(G.sx - shadowW * s / 2), Math.round(G.sy - Math.max(1, s / 2)), Math.round(shadowW * s), Math.max(1, Math.round(s)));
      drawParts(partsFor(), Math.round(G.sx), Math.round(G.sy), s, rows, Math.round(G.sy - P.sy));
    } });
    // grass kicked up by a sliding tackle
    for (const d of st.dust) things.push({ z: d.z + 0.01, draw: () => {
      const G = proj(d.x, 0.1, d.z, f, hz); if (!G) return; const s = blockSize(G), a = 1 - d.age;
      if (a <= 0) return; g.globalAlpha = a;
      for (let i = 0; i < 3; i++) R(G.sx - 2 * s + i * 2 * s, G.sy - (2 + i % 2) * s - d.age * 3 * s, Math.max(1, s), Math.max(1, s), i % 2 ? "#c6ff8a" : "#e8ffe0");
      g.globalAlpha = 1;
    } });
    // you
    const run = p.run ?? 0;
    const runPose: HeroPose = run > .5 ? (step(110) % 2 ? "runA" : "runB") : run > 0 ? (step(300) % 2 ? "runA" : "stand") : "stand";
    const heroPose: HeroPose = p.pose ?? (p.kickT != null ? "kick" : runPose);
    put(p.x, p.z, p.y ?? 0, () => back(KITS.hero, heroPose), 22, heroPose === "sit" ? 12 : 8);
    // defenders: waiting, sliding in, or down on the grass after the tackle
    st.defs.forEach((d, i) => {
      if (d.pose === "slide") put(d.x, d.z, 0, () => front(KITS.def, "slide", d.dir ?? 1), 22, 14);
      else put(d.x, d.z, 0, () => front(KITS.def, d.ready ? ((step(260) + i) % 2 ? "readyA" : "readyB") : "readyA"));
    });
    // keeper
    const kp = st.keeper, kz = GOAL_Z + 0.8;
    if (kp.lie && (kp.lieT ?? 1) > .3) put(kp.x, kz, kp.y ?? 0, () => lying(front(KITS.keep, "dive"), kp.x < 0 ? -1 : 1), 10, 22);
    else put(kp.x, kz, 0, () => front(KITS.keep, (step(400) % 2) ? "readyA" : "readyB"));
    // ball
    const b = st.ball;
    if (b) things.push({ z: b.z, draw: () => {
      const P = proj(b.x, b.y ?? 0.2, b.z, f, hz), G = proj(b.x, 0, b.z, f, hz); if (!P || !G) return;
      const cell = Math.max(0.5, blockSize(G) * 0.5);
      g.fillStyle = "rgba(7,5,26,.45)"; g.fillRect(Math.round(G.sx - 4 * cell), Math.round(G.sy - 1), Math.round(8 * cell), 1);
      drawBall(Math.round(P.sx), Math.round(P.sy + 0.11 * P.s), cell, step(st.ballSpin > 8 ? 70 : 160) % 2);
    } });
    things.sort((a, c) => a.z - c.z).forEach((o) => o.draw());
    if (st.marker) { const P = proj(p.x, 2.45, p.z, f, hz); if (P) { const y = Math.round(P.sy) - (step(600) % 2 ? 1 : 0); for (let i = 0; i < 3; i++) R(P.sx - 3 + i, y + i, 7 - 2 * i, 1, "#ffd23f"); } }
    if (st.confetti) for (let i = 0; i < 40; i++) R((i * 37 + step(80) * (1 + i % 3)) % NW, (i * 53 + step(60) * (1 + i % 2)) % hz * 1.6, 2, 2, ["#ffd23f", "#ff4d6d", "#3ee6ff", "#ff5fa2", "#7cf03d"][i % 5]);
  }

  return { draw, snapCamera: () => { cam.snap = true; }, destroy: () => ro.disconnect() };
}

// ---------- the run as a little pixel pitch (the end-of-run card and the day's board) ----------
const FIG: Record<string, string[]> = {
  stand: ["..hhh..", "..sss..", "..sss..", ".rrrrr.", "r.rrr.r", "s.rrr.s", "..kkk..", "..s.s..", "..s.s..", "..r.r..", "..w.w.."],
  slid: [".hh.........", ".ss.........", "rrrr........", "srrrkk......", "..rkkssssrww"],
  sit: [".hhh.", ".hhh.", "yyyyy", "yykyy", "wkkkw"],
  heart: [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."],
  ball: [".w.", "wbw", ".w."],
};
const figCol = (k: Kit): Record<string, string> => ({ h: k.hair, s: k.skin, r: k.shirt, k: "#07051a", w: "#ffffff", y: "#ffd23f", b: "#1d1838" });
const SIL: Record<string, string> = { h: "#2a2263", s: "#2a2263", r: "#2a2263", k: "#2a2263", w: "#2a2263" };
const DEFC = figCol(KITS.def), HEROC = figCol(KITS.hero), BALLC = { w: "#ffffff", b: "#1d1838" };
function fig(ctx: CanvasRenderingContext2D, name: string, x: number, ground: number, col: Record<string, string>, alpha = 1) {
  const rows = FIG[name]; ctx.globalAlpha = alpha;
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "." || !col[ch]) return; ctx.fillStyle = col[ch]; ctx.fillRect(x + i, ground - rows.length + j, 1, 1); }));
  ctx.globalAlpha = 1;
}
export type Outcome = "beat" | "miss" | "out" | null;
/** One defender's square: beaten (down on the grass), cost you the heart (a cracked heart), took you down, or not reached. */
function cell(ctx: CanvasRenderingContext2D, x: number, g0: number, res: Outcome) {
  if (res === "beat") fig(ctx, "slid", x - 6, g0, DEFC, .8);
  else if (res === "miss") {
    fig(ctx, "slid", x - 6, g0, DEFC, .8); fig(ctx, "heart", x - 1, g0 - 7, { h: "#ff4d6d" });
    ctx.fillStyle = "#07051a"; [[2, -13], [3, -12], [2, -11], [3, -10]].forEach(([a, b]) => ctx.fillRect(x + a, g0 + b, 1, 1));
  } else if (res === "out") { fig(ctx, "stand", x - 3, g0, DEFC); fig(ctx, "ball", x + 4, g0, BALLC); fig(ctx, "sit", x - 9, g0, HEROC); }
  else fig(ctx, "stand", x - 3, g0, SIL);
}
export const STRIP_W = 112, STRIP_H = 22;
/** A run as a strip of pitch: the five defenders, your dotted run, and the ball in the net if you scored. */
export function drawStrip(c: HTMLCanvasElement, res: Outcome[], goal: boolean, k = 3) {
  c.width = STRIP_W * k; c.height = STRIP_H * k;
  const x = c.getContext("2d")!; x.setTransform(k, 0, 0, k, 0, 0);
  for (let i = 0; i < STRIP_W; i += 8) { x.fillStyle = (i / 8) % 2 ? C.g1 : C.g2; x.fillRect(i, 0, 8, STRIP_H); }
  x.fillStyle = C.line; x.fillRect(1, 0, 1, STRIP_H);                                   // the halfway line
  const g0 = STRIP_H - 3, out = res.indexOf("out"), end = out >= 0 ? 10 + out * 19 - 8 : STRIP_W - 9;
  x.fillStyle = "rgba(232,255,224,.75)"; for (let i = 3; i < end; i += 3) x.fillRect(i, g0 + 1, 1, 1);   // your run, dotted
  for (let i = 0; i < 5; i++) cell(x, 12 + i * 19, g0, res[i] ?? null);
  const gx = STRIP_W - 12;                                                                  // the goal
  x.fillStyle = "#8279c4"; for (let j = 0; j < 9; j += 2) x.fillRect(gx + 1, g0 - 9 + j, 9, 1); for (let i = 1; i < 10; i += 2) x.fillRect(gx + i, g0 - 9, 1, 9);
  x.fillStyle = "#ffffff"; x.fillRect(gx, g0 - 10, 11, 1); x.fillRect(gx, g0 - 10, 1, 11); x.fillRect(gx + 10, g0 - 10, 1, 11);
  if (goal) { fig(x, "ball", gx + 4, g0 - 2, BALLC); x.fillStyle = "#ffd23f"; [[-3, -12], [12, -12], [-2, -4], [13, -6], [5, -13]].forEach(([a, b]) => x.fillRect(gx + a, g0 + b, 1, 1)); }
}
/** A single defender's square (or the goal), for the run recap. */
export function drawIcon(c: HTMLCanvasElement, r: Outcome | "goal", k = 2) {
  c.width = 15 * k; c.height = 14 * k;
  const x = c.getContext("2d")!; x.setTransform(k, 0, 0, k, 0, 0);
  if (r === "goal") {
    x.fillStyle = "#8279c4"; for (let j = 3; j < 12; j += 2) x.fillRect(3, j, 9, 1);
    x.fillStyle = "#ffffff"; x.fillRect(2, 2, 11, 1); x.fillRect(2, 2, 1, 11); x.fillRect(12, 2, 1, 11); fig(x, "ball", 6, 12, BALLC);
  } else cell(x, r === "out" ? 10 : 8, 13, r);
}
