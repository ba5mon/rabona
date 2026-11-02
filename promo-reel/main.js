// RABONA reel: a 16-bit pixel film about naming the answer nobody else gives.
// Native 180×320, scaled ×6 to 1080×1920. render(t) is deterministic.
import { clamp, lerp, seg, eo, eio, hash } from '/core/lib.js';
import { W, H, P, g, fb, rect, px, line, disc, ring, vgrad, checker, sprite, text, bigText, textW, wrap, post, bayer } from './px.js';
import { DUR, SC, HIT, CUES, vt } from './timeline.js';

const cv = document.getElementById('c');
cv.width = innerWidth || 1080; cv.height = innerHeight || 1920;
const out = cv.getContext('2d'); out.imageSmoothingEnabled = false;
const S = cv.width / W;

const q12 = t => Math.floor(t * 12) / 12;            // character stepping
const q8 = t => Math.floor(t * 8) / 8;
const up = s => s.toUpperCase();

// ---------------- events (sound) ----------------
const EV = [];
const ev = (t, type, o = {}) => EV.push({ t: +t.toFixed(3), type, ...o });
for (const c of CUES) { const n = up(c.text).length; for (let i = 0; i < n; i += 2) ev(c.t0 + 0.05 + i / 38, 'blip'); ev(c.t0, 'box'); }
ev(0, 'crowdBed', { t1: 3.6 });
[SC.crowd1, SC.common, SC.crowd2, SC.rare, SC.crowd3, SC.rabona, SC.title].forEach(t => ev(t - 0.12, 'mosaic'));
ev(HIT.messi, 'chant', { t1: 5.4 });
ev(HIT.commonKick, 'kickSoft'); ev(HIT.commonNet, 'netSoft'); ev(HIT.commonCall, 'jingle', { n: 1 });
ev(HIT.hurst - 0.05, 'pop'); ev(HIT.hurst, 'murmur', { t1: 7.9 });
ev(HIT.rareKick, 'kick'); ev(HIT.rareKick, 'whoosh'); ev(HIT.rareNet, 'net'); ev(HIT.rareNet, 'thud'); ev(HIT.rareCall, 'jingle', { n: 3 }); ev(HIT.rareNet, 'cheer', { t1: 9.9 });
ev(HIT.vava - 0.05, 'pop');
HIT.grey.forEach((t, i) => ev(t, 'bitdrop', { k: i }));
ev(11.55, 'heart'); ev(11.95, 'heart', { v: 0.7 });
ev(12.35, 'step'); ev(12.6, 'step'); ev(12.85, 'step');
ev(HIT.rabonaKick, 'kick'); ev(HIT.rabonaKick, 'swish'); ev(HIT.rabonaNet, 'net'); ev(HIT.rabonaNet, 'thud'); ev(HIT.rabonaNet, 'roar', { t1: 15.3 });
ev(HIT.rabonaNet, 'flood'); ev(HIT.million, 'fanfare');
for (let i = 0; i < 6; i++) ev(HIT.rabonaNet + 0.2 + i * 0.22, 'firework', { p: (i % 2) ? 0.4 : -0.4 });
ev(SC.title + 0.1, 'fall'); ev(HIT.slam, 'slam');
HIT.rows.forEach(t => ev(t, 'cursor'));
ev(SC.menu, 'slide');
ev(SC.end, 'crowdBed', { t1: DUR });
ev(HIT.press, 'item');
for (let t = HIT.press + 0.5; t < DUR - 0.3; t += 0.6) ev(t, 'tick');
window.EV = EV; window.DUR = DUR;

// ---------------- figures ----------------
// Pose points relative to the pelvis, in units (×s px). y down. Back or front view.
const KIT_HERO = { shirt: P.gold, shirtD: P.goldD, shorts: P.ink, sock: P.gold, boot: P.ink, skin: P.skin1, hair: P.hair };
const KIT_KEEP = { shirt: P.red, shirtD: P.redD, shorts: P.ink, sock: P.red, boot: P.ink, skin: P.skin0, hair: P.hair, gloves: P.chalk };
const POSE = {
  idle: { lK: [-2, 5], lF: [-3, 10], rK: [2, 5], rF: [3, 10], lH: [-6, -1], rH: [6, -1] },
  runA: { lK: [-3, 4], lF: [-3, 8], rK: [2, 5], rF: [3, 10], lH: [-5, -5], rH: [6, 0] },
  runB: { lK: [-2, 5], lF: [-3, 10], rK: [3, 4], rF: [3, 8], lH: [-6, 0], rH: [5, -5] },
  plant: { lK: [-2, 5], lF: [-2, 10], rK: [4, 4], rF: [6, 7], lH: [-8, -4], rH: [7, -2] },
  strike: { lK: [-2, 5], lF: [-2, 10], rK: [2, 3], rF: [1, 1], lH: [-8, -5], rH: [8, -4] },
  follow: { lK: [-2, 5], lF: [-2, 10], rK: [1, 1], rF: [-1, -4], lH: [-8, -7], rH: [8, -6] },
  wrap: { lK: [-1, 5], lF: [-1, 10], rK: [-2, 5], rF: [-7, 6], lH: [-9, -3], rH: [8, -5], behind: true },
  rabona: { lK: [-1, 5], lF: [-1, 10], rK: [-4, 3], rF: [-8, 1], lH: [-9, -6], rH: [9, -6], behind: true },
  cheer: { lK: [-2, 5], lF: [-3, 10], rK: [2, 5], rF: [3, 10], lH: [-6, -15], rH: [6, -15] },
  // keeper
  set: { lK: [-4, 5], lF: [-5, 10], rK: [4, 5], rF: [5, 10], lH: [-8, -3], rH: [8, -3] },
  diveL: { lK: [-3, 5], lF: [-2, 10], rK: [3, 4], rF: [6, 7], lH: [-10, -10], rH: [-4, -12], lean: -1.1 },
  diveR: { lK: [-3, 4], lF: [-6, 7], rK: [3, 5], rF: [2, 10], lH: [4, -12], rH: [10, -10], lean: 1.1 },
  flop: { lK: [-3, 5], lF: [-2, 10], rK: [3, 4], rF: [6, 7], lH: [-10, -6], rH: [-6, -9], lean: -1.45 },
};
const mixPose = (a, b, f) => { const o = { lean: lerp(a.lean || 0, b.lean || 0, f), behind: f < 0.5 ? a.behind : b.behind }; for (const k of ['lK', 'lF', 'rK', 'rF', 'lH', 'rH']) o[k] = [lerp(a[k][0], b[k][0], f), lerp(a[k][1], b[k][1], f)]; return o; };

function figure(x, y, s, pose, kit, view = 'back') {
  const lean = pose.lean || 0, ca = Math.cos(lean), sa = Math.sin(lean);
  const box = Math.ceil(40 * s), ox = box / 2, oy = box / 2 + 2 * s;       // pelvis inside the sprite box
  const T = ([u, v]) => [ox + (u * ca - v * sa) * s, oy + (u * sa + v * ca) * s];
  const lw = Math.max(2, Math.round(1.6 * s)), tw = Math.max(4, Math.round(5 * s));
  sprite(x - ox, y - oy - 10 * s * ca, box, box, () => {
    const hipL = T([-2, 0]), hipR = T([2, 0]), sh = T([0, -8]), pel = T([0, 0]);
    const leg = (hip, k, f, near) => {
      const K = T(k), Fp = T(f);
      line(hip[0], hip[1], K[0], K[1], kit.skin, lw);
      line(K[0], K[1], Fp[0], Fp[1], near ? kit.sock : kit.shirtD, lw);
      rect(Fp[0] - lw / 2, Fp[1] - 1, lw + 1, Math.max(2, s * 1.2), kit.boot);
    };
    const arm = (sx, h) => { const S0 = T([sx, -7.5]), Hh = T(h); line(S0[0], S0[1], Hh[0], Hh[1], kit.shirt, lw); rect(Hh[0] - 1, Hh[1] - 1, 2, 2, kit.gloves || kit.skin); };
    // the crossing leg goes behind the standing leg
    if (pose.behind) leg(hipR, pose.rK, pose.rF, false);
    if (!pose.behind) { leg(hipL, pose.lK, pose.lF, true); leg(hipR, pose.rK, pose.rF, true); }
    else leg(hipL, pose.lK, pose.lF, true);
    arm(-3, pose.lH); arm(3, pose.rH);
    line(pel[0], pel[1] - 1, sh[0], sh[1], kit.shirt, tw);                 // torso
    const sd = T([-1.5, -4]); line(sd[0], sd[1], T([-1.5, -1])[0], T([-1.5, -1])[1], kit.shirtD, Math.max(1, Math.round(s)));
    const sk = T([0, 0]); line(sk[0] - tw / 2, sk[1], sk[0] + tw / 2 - 1, sk[1], kit.shorts, Math.max(2, Math.round(2 * s)));
    const hd = T([0, -12]);
    disc(hd[0], hd[1], Math.round(2.6 * s), view === 'back' ? kit.hair : kit.skin);
    if (view === 'front') { rect(hd[0] - 2 * s, hd[1] - 2.6 * s, 4.4 * s, 1.6 * s, kit.hair); px(hd[0] - s, hd[1], P.ink); px(hd[0] + s, hd[1], P.ink); }
    else { px(hd[0] - 2.6 * s, hd[1], kit.skin); px(hd[0] + 2.6 * s - 1, hd[1], kit.skin); }
    if (kit.cap) { rect(hd[0] - 2.6 * s, hd[1] - 2.8 * s, 5.4 * s, 1.6 * s, kit.cap); }
  });
}

// Crowd fan, 10×15 cells drawn at scale sc, arms up or down.
function fan(x, y, shirt, hair, armsUp, standing = 0, cap = null, sc = 2) {
  y -= standing;
  sprite(x - 5 * sc, y - 14 * sc, 10 * sc, 15 * sc, () => {
    const L = (u, v, w, h, c) => rect(u * sc, v * sc, w * sc, h * sc, c);
    L(2, 7, 6, 7, shirt); L(4, 8, 2, 5, shirt === P.chalk ? P.silver : P.ink);
    if (armsUp) { L(0, 1, 2, 7, shirt); L(8, 1, 2, 7, shirt); L(0, 0, 2, 1, P.skin0); L(8, 0, 2, 1, P.skin0); }
    else { L(1, 8, 1, 4, shirt); L(8, 8, 1, 4, shirt); }
    L(3, 2, 4, 5, P.skin1); L(3, 2, 4, 1, hair); L(4, 4, 1, 1, P.ink); L(6, 4, 1, 1, P.ink);
    if (cap) { L(2, 1, 6, 2, cap); L(6, 2, 3, 1, cap); }
  });
}

function bubble(x, y, s, col = P.ink, fill = P.chalk) {
  const w = textW(s) + 6, h = 11, x0 = Math.round(x - w / 2);
  sprite(x0, y - h - 3, w, h + 3, () => {
    rect(0, 0, w, h, fill); rect(w / 2 - 1, h, 3, 1, fill); rect(w / 2, h + 1, 1, 2, fill);
    text(s, 3, 2, col);
  });
}

// ---------------- UI ----------------
function windowBox(x, y, w, h, fillA = P.navy2, fillB = P.plum) {
  rect(x, y, w, h, P.ink); rect(x + 1, y + 1, w - 2, h - 2, P.white); rect(x + 2, y + 2, w - 4, h - 4, P.silver);
  for (let j = 0; j < h - 6; j++) for (let i = 0; i < w - 6; i++) px(x + 3 + i, y + 3 + j, (j / (h - 6)) * 0.9 > bayer(i, j) ? fillB : fillA);
  // rounded corners
  for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) px(cx, cy, P.ink);
}
function portrait(x, y) {
  rect(x, y, 22, 22, P.ink); rect(x + 1, y + 1, 20, 20, P.plum2);
  disc(x + 11, y + 12, 6, P.skin1); rect(x + 5, y + 5, 12, 4, P.hair); rect(x + 4, y + 7, 2, 4, P.hair);
  px(x + 9, y + 12, P.ink); px(x + 13, y + 12, P.ink); rect(x + 10, y + 15, 3, 1, P.skin2);
  line(x + 3, y + 10, x + 11, y + 3, P.silver); line(x + 11, y + 3, x + 19, y + 10, P.silver);   // headset band
  rect(x + 3, y + 10, 3, 4, P.edge); rect(x + 17, y + 10, 3, 4, P.edge);
  line(x + 5, y + 14, x + 9, y + 18, P.silver); rect(x + 9, y + 17, 3, 2, P.ink);                // mic
}
const BOX = { x: 4, y: 186, w: 172, h: 62 };
function dialog(t) {
  const c = CUES.find(c => t >= c.t0 && t < c.t1); if (!c) return;
  const k = seg(t, c.t0, c.t0 + 0.12);
  const yy = BOX.y + Math.round((1 - eo(k)) * 12);
  windowBox(BOX.x, yy, BOX.w, BOX.h);
  portrait(BOX.x + 6, yy + 6);
  const full = up(c.text), shown = Math.floor((t - c.t0 - 0.05) * 38);
  const lines = wrap(full, BOX.w - 42); let n = 0;
  lines.forEach((ln, i) => {
    const vis = ln.slice(0, clamp(shown - n, 0, ln.length)); n += ln.length + 1;
    text(vis, BOX.x + 34, yy + 8 + i * 10, P.chalk, 1, P.ink);
  });
  if (shown >= full.length && Math.floor(t * 3) % 2 === 0) text('▼', BOX.x + BOX.w - 11, yy + BOX.h - 9, P.gold);
}
function questionTag() {
  windowBox(4, 40, 172, 15, P.ink, P.navy2);
  text('Q:', 9, 44, P.gold); text('WORLD CUP FINAL SCORER?', 23, 44, P.chalk);
}
const callouts = [];
function callout(t, t0, lines) {
  if (t < t0) return;
  const pop = t - t0 < 1 / 12 ? 1 : 0; let y = 62;
  for (const [s, sc, col, dy] of lines) {
    const b = bigText(s, 90, y + (dy || 0), sc + pop, col, P.ink);
    callouts.push({ id: s, text: s, x0: b.x0 * S, y0: b.y0 * S, x1: b.x1 * S, y1: b.y1 * S });
    y += 7 * (sc + pop) + 6;
  }
}

// ---------------- scenes ----------------
function stars(y0, y1, seed, tw = 0) {
  for (let i = 0; i < 70; i++) { const x = Math.floor(hash(i * 3.1 + seed) * W), y = y0 + Math.floor(hash(i * 7.7 + seed) * (y1 - y0)); if ((Math.floor(tw * 4 + i) % 9) !== 0) px(x, y, i % 5 ? P.silver : P.cyan); }
}
function crowdDots(y0, h, seed, ink = P.plum2) {
  rect(0, y0, W, h, ink);
  const cols = [P.red, P.cyan, P.pink, P.lilac, P.orange, P.violet, P.chalk, P.skin1];
  for (let y = y0 + 1; y < y0 + h - 1; y += 2) for (let x = (y & 2) ? 0 : 1; x < W; x += 2) if (hash(x * 1.3 + y * 7.1 + seed) > 0.35) px(x, y, cols[Math.floor(hash(x * 9.7 + y * 3.3 + seed) * cols.length)]);
}
function grass(y0, y1, phase = 0) {
  let y = y0, n = 0;
  while (y < y1) { const h = 3 + Math.floor(n * 1.6); rect(0, y, W, Math.min(h, y1 - y), (n + phase) % 2 ? P.grass0 : P.grass1); y += h; n++; }
}

// World 180×440 for the wide stadium shot; camera tilts down.
function stadium(t, camY, playerTrick) {
  const o = -camY;
  vgrad(0, o, W, 90, P.sky0, P.sky1); vgrad(0, o + 90, W, 80, P.sky1, P.haze);
  stars(o, o + 120, 4, t);
  // floodlight towers and beams
  for (const [tx, dir] of [[14, 1], [166, -1]]) {
    rect(tx - 1, o + 36, 2, 120, P.plum2);
    rect(tx - 11, o + 24, 22, 13, P.ink);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) rect(tx - 10 + i * 4, o + 25 + j * 4, 3, 3, (i + j + Math.floor(t * 2)) % 7 ? P.light : P.goldL);
    for (let j = 0; j < 110; j++) { const w = 6 + j * 0.5, x0 = tx + dir * j * 0.55 - w / 2; checker(Math.round(x0), o + 38 + j, Math.round(w), 1, P.beam, 0); }
  }
  // stands
  rect(0, o + 146, W, 4, P.ink);
  crowdDots(o + 150, 30, 1, P.plum);
  rect(0, o + 180, W, 2, P.ink);
  crowdDots(o + 182, 32, 2, P.plum2);
  // LED ad boards
  rect(0, o + 214, W, 9, P.ink);
  const msg = 'RABONA · DAILY FOOTBALL QUIZ · RARE ANSWERS WIN · ', mw = textW(msg);
  const sx = -Math.floor(t * 30) % mw;
  text(msg, sx, o + 215, P.pink); text(msg, sx + mw + 4, o + 215, P.pink);
  // pitch
  grass(o + 223, o + 440);
  rect(0, o + 224, W, 1, P.line);
  line(90, o + 224, 90, o + 440, P.line);
  ring(90, o + 282, 56, 15, P.line);
  disc(90, o + 282, 1, P.line);
  // the player, at the centre spot, juggling
  const tq = q8(t), bob = Math.floor(tq * 4) % 2;
  figure(90, o + 290, 1.3, playerTrick ? POSE.idle : POSE.idle, KIT_HERO, 'front');
  if (playerTrick) { const h = Math.abs(Math.sin(tq * Math.PI * 2)) * 10; ball(97, o + 288 - h, 4, tq); }
  else ball(97, o + 288 - bob, 4, tq);
}

function ball(x, y, d, t) {
  x = Math.round(x); y = Math.round(y);
  sprite(x - d / 2, y - d / 2, d, d, () => {
    disc(d / 2, d / 2, Math.max(1, Math.floor(d / 2) - (d < 4 ? 1 : 0)), P.white);
    if (d >= 4) { const k = Math.floor(t * 12) % 2; px(d / 2 - 1 + k, d / 2 - 1, P.ink); px(d / 2 + 1 - k, d / 2 + 1, P.ink); }
  });
}

// Crowd stand, close. Fans in a grid; special fans flagged.
const ROWS = 6, COLS = 4;
const FAN_COLS = [P.red, P.cyan, P.pink, P.orange, P.violet, P.lilac, P.chalk, P.red, P.pink];
const fanAt = (r, c) => ({ x: 26 + c * 42 + (r % 2 ? 10 : -4), y: 106 + r * 30 });
const HURST_FAN = [1, 3], HERO_FAN = [2, 1];
function crowd(t, mode) {
  rect(0, 0, W, H, P.navy);
  crowdDots(0, 74, 9, P.plum);                                            // upper tier behind
  for (let r = 0; r < ROWS; r++) { const y = 106 + r * 30; rect(0, y - 2, W, 8, P.plum2); rect(0, y + 6, W, 1, P.ink); rect(0, y + 7, W, 21, P.navy2); }
  const tq = q8(t);
  const bubbles = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const { x, y } = fanAt(r, c), id = r * COLS + c;
    const hero = r === HERO_FAN[0] && c === HERO_FAN[1], hurst = r === HURST_FAN[0] && c === HURST_FAN[1];
    let shirt = FAN_COLS[Math.floor(hash(id * 2.3) * FAN_COLS.length)], cap = null, armsUp = false, stand = 0;
    const bob = Math.floor(tq * 4 + id) % 2;
    if (hero) { shirt = P.gold; cap = P.goldD; }
    if (hurst) shirt = P.cyan;
    if (mode === 'messi') {
      const t0 = HIT.messi + hash(id * 5.1) * 0.9;
      if (!hero && !hurst && t >= t0) { armsUp = Math.floor((t - t0) * 4) % 2 === 0; if ((r + c) % 2 === 0) bubbles.push([x, y - 29 - bob, 'MESSI']); }
    }
    if (mode === 'hurst' && hurst && t >= HIT.hurst - 0.15) { stand = 3; armsUp = true; if (t >= HIT.hurst) bubbles.push([x, y - 33, 'HURST', P.cyanD]); }
    if (mode === 'vava' && hero && t >= HIT.vava - 0.2) { stand = 3; armsUp = Math.floor(t * 6) % 2 === 0; if (t >= HIT.vava) bubbles.push([x, y - 33, 'VAVÁ?!', P.goldD]); }
    fan(x, y + (armsUp ? 0 : bob), shirt, P.hair, armsUp, stand * 2, cap);
  }
  for (const [x, y, s, col] of bubbles) bubble(clamp(x, 18, 162), y, s, col || P.ink);
}

// Behind the striker, looking at the goal.
const GOAL = { x0: 22, x1: 158, top: 78, line: 134 };
function goalScene(t, shot) {
  rect(0, 0, W, 70, P.navy);
  crowdDots(0, 58, 11, P.plum);
  rect(0, 58, W, 2, P.ink);
  rect(0, 60, W, 9, P.ink);
  const msg = 'RARER = BETTER · ', mw = textW(msg); for (let x = -Math.floor(t * 20) % mw; x < W; x += mw + 4) text(msg, x, 61, P.cyan);
  grass(69, 186);
  rect(0, 186, W, 134, P.grass0);
  // net
  rect(GOAL.x0 + 4, GOAL.top - 4, GOAL.x1 - GOAL.x0 - 8, GOAL.line - GOAL.top, P.navy2);
  for (let x = GOAL.x0 + 4; x < GOAL.x1 - 4; x += 4) line(x, GOAL.top - 4, x, GOAL.line - 2, P.net);
  for (let y = GOAL.top - 4; y < GOAL.line - 2; y += 4) line(GOAL.x0 + 4, y, GOAL.x1 - 5, y, P.edge);
  rect(GOAL.x0, GOAL.line, GOAL.x1 - GOAL.x0, 1, P.line);
  line(0, 160, GOAL.x0 - 14, GOAL.line, P.line); line(W, 160, GOAL.x1 + 14, GOAL.line, P.line);
  line(GOAL.x0 - 22, 152, GOAL.x1 + 22, 152, P.line);
  line(GOAL.x0 - 22, 152, GOAL.x0 - 10, GOAL.line, P.line); line(GOAL.x1 + 22, 152, GOAL.x1 + 10, GOAL.line, P.line);
  disc(90, 170, 1, P.line);

  const sp = shot.spec, tq = q12(t);
  // ball flight
  const u = clamp((t - sp.kick) / (sp.net - sp.kick));
  let bx = 92, by = 172, bd = 5;
  if (t >= sp.kick) {
    const e = sp.ease(u);
    bx = lerp(92, sp.tx, e) + sp.curl * Math.sin(Math.PI * e);
    by = lerp(172, sp.ty, e) - sp.arc * 4 * e * (1 - e);
    bd = Math.round(lerp(5, 3, e));
  }
  // net bulge after the goal
  const after = t - sp.net;
  // keeper
  const kf = clamp((tq - sp.kick - sp.kDelay) / sp.kDur);
  const kp = mixPose(POSE.set, POSE[sp.dive], eio(kf));
  const kx = 90 + sp.kDx * eio(kf), ky = GOAL.line - 2 - (sp.dive === 'flop' ? 0 : Math.sin(Math.PI * kf) * 8);
  // posts and bar in front of the net, keeper in front of the posts
  if (after >= 0) { ring(Math.round(sp.tx), Math.round(sp.ty), 4 + (after < 0.15 ? 1 : 0), 3, P.net); }
  figure(kx, ky, 1.15, kp, KIT_KEEP, 'front');
  if (after >= 0 && after < 0.6) ball(sp.tx + (after < 0.2 ? 0 : 0), sp.ty + Math.min(after * 30, 8), 3, t);
  rect(GOAL.x0 - 2, GOAL.top - 6, 3, GOAL.line - GOAL.top + 6, P.post); rect(GOAL.x1 - 1, GOAL.top - 6, 3, GOAL.line - GOAL.top + 6, P.post);
  rect(GOAL.x0 - 2, GOAL.top - 6, GOAL.x1 - GOAL.x0 + 3, 3, P.post);
  if (after < 0) {
    // shadow + ball
    if (t >= sp.kick) checker(Math.round(bx) - 2, Math.round(lerp(172, sp.ty + 6, u)) + 2, 4, 1, P.grassD);
    ball(bx, by, bd, t);
  }
  // striker (back view)
  const st = striker(t, sp);
  figure(st.x, 184, 1.7, st.pose, KIT_HERO, 'back');
  if (sp.name === 'rabona' && t >= sp.kick && t < sp.kick + 0.7) bigText('RABONA!', 52, 118, 1, P.gold);
}
function striker(t, sp) {
  const tq = q12(t);
  const a = sp.runFrom, k = sp.kick;
  if (tq < a) return { x: 70, pose: POSE.idle };
  if (tq < k - 0.12) { const f = (tq - a) / (k - 0.12 - a); return { x: lerp(66, 82, f), pose: Math.floor(tq * 8) % 2 ? POSE.runA : POSE.runB }; }
  const seq = sp.name === 'rabona' ? [[POSE.plant, 0], [POSE.wrap, 0.08], [POSE.rabona, 0.17], [POSE.cheer, 0.9]] : [[POSE.plant, 0], [POSE.strike, 0.06], [POSE.follow, 0.14], [POSE.cheer, 0.9]];
  let pose = seq[0][0];
  for (const [p, dt] of seq) if (tq >= k - 0.12 + dt) pose = p;
  return { x: 84, pose };
}
const SHOTS = {
  common: { name: 'common', runFrom: SC.common + 0.02, kick: HIT.commonKick, net: HIT.commonNet, tx: 74, ty: 128, curl: 0, arc: 0, ease: u => u, dive: 'flop', kDx: -12, kDelay: 0.12, kDur: 0.3 },
  rare: { name: 'rare', runFrom: SC.rare + 0.1, kick: HIT.rareKick, net: HIT.rareNet, tx: 136, ty: 94, curl: 0, arc: 6, ease: u => u, dive: 'diveR', kDx: 22, kDelay: 0.06, kDur: 0.25 },
  rabona: { name: 'rabona', runFrom: 12.3, kick: HIT.rabonaKick, net: HIT.rabonaNet, tx: 150, ty: 82, curl: -26, arc: 22, ease: u => eo(u) * 0.3 + u * 0.7, dive: 'diveL', kDx: -18, kDelay: 0.1, kDur: 0.3 },
};

// Fireworks over the goal after the rabona.
function fireworks(t, t0) {
  for (let i = 0; i < 6; i++) {
    const s = t - (t0 + 0.2 + i * 0.22); if (s < 0 || s > 1.1) continue;
    const cx = 30 + hash(i * 3.7) * 120, cy = 20 + hash(i * 5.3) * 40, cols = [P.gold, P.cyan, P.pink, P.lime, P.violet, P.orange];
    const c = cols[i % cols.length], r = eo(s / 0.8) * 22;
    for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r + s * s * 10; if (s < 0.9 || k % 2) { px(x, y, c); if (s < 0.4) px(x + 1, y, P.light); } }
  }
}

function titleBg(t) {
  vgrad(0, 0, W, 200, P.sky0, P.sky1); vgrad(0, 200, W, 60, P.sky1, P.haze);
  stars(0, 220, 21, t);
  grass(260, 320); rect(0, 260, W, 1, P.line);
}
function logo(t, y, sc, at) {
  const grad = j => [P.lime, P.lime, P.pitch, P.pitch, P.pitch, P.grass0, P.grass0][j];
  const pop = t - at < 1 / 12 ? 1 : 0;
  return bigText('RABONA', 90, y - pop * 3, sc + pop, grad, P.ink, P.grassD);
}
function spinBall(x, y, t) {
  sprite(x - 8, y - 8, 17, 17, () => {
    disc(8, 8, 8, P.white);
    const f = Math.floor(t * 8) % 4;
    const pts = [[8, 8], [3 + f, 4], [13 - f, 5], [4, 12 - f], [12, 12]];
    for (const [a, b] of pts) { rect(a - 1, b - 1, 3, 3, P.ink); }
    for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) if ((i - 8) ** 2 + (j - 8) ** 2 <= 64 && i + j > 20 && bayer(i, j) < 0.5) px(i, j, P.silver);
  });
}
function title(t) {
  titleBg(t);
  const a = SC.title, s = HIT.slam;
  if (t < s) { const f = eo(seg(t, a, s)); spinBall(90, Math.round(lerp(-20, 66, f)), t); return; }
  const by = 66 - Math.abs(Math.sin((t - s) * 3)) * 6;
  spinBall(90, Math.round(by), t);
  const b = logo(t, 92, 4, s);
  callouts.push({ id: 'logo', text: 'RABONA', x0: b.x0 * S, y0: b.y0 * S, x1: b.x1 * S, y1: b.y1 * S });
  if (t > s + 0.3) {
    const tag = 'DAILY FOOTBALL QUIZ'; text(tag, 90 - textW(tag) / 2, 132, P.cyan, 1, P.ink);
    const cols = [P.lilac, P.pitch, P.cyan, P.violet, P.orange, P.gold];
    cols.forEach((c, i) => { if (t > s + 0.4 + i * 0.08) { rect(36 + i * 19, 146, 10, 10, P.ink); rect(37 + i * 19, 147, 8, 8, c); } });
    if (t > s + 1.0) { const m = 'RARER ANSWER = MORE POINTS'; text(m, 90 - textW(m) / 2, 162, P.chalk, 1, P.ink); }
  }
}
function menu(t) {
  titleBg(t);
  logo(t, 44, 2, -9);
  const k = eo(seg(t, SC.menu, SC.menu + 0.3)), x = 12 + Math.round((1 - k) * 170);
  windowBox(x, 70, 156, 104);
  text("TODAY'S MATCH", x + 10, 78, P.gold, 1, P.ink);
  const rows = [['7', 'QUESTIONS'], ['=', 'SAME FOR EVERYONE'], ['*', 'NEW EVERY DAY']];
  let cur = -1;
  rows.forEach(([icon, label], i) => {
    const t0 = HIT.rows[i]; if (t < t0) return; cur = i;
    const yy = 100 + i * 22, sl = Math.round((1 - eo(seg(t, t0, t0 + 0.2))) * 40);
    // icon: little ball / equal bars / sun-ish star
    const ix = x + 24 + sl;
    if (icon === '7') { disc(ix + 3, yy + 3, 3, P.white); px(ix + 3, yy + 3, P.ink); }
    if (icon === '=') { rect(ix, yy + 1, 7, 2, P.cyan); rect(ix, yy + 4, 7, 2, P.cyan); }
    if (icon === '*') { rect(ix + 2, yy, 3, 7, P.pink); rect(ix, yy + 2, 7, 3, P.pink); }
    text(i === 0 ? '7 ' + label : label, x + 36 + sl, yy, P.chalk, 1, P.ink);
  });
  if (cur >= 0) { const bob = Math.floor(t * 4) % 2; text('▶', x + 10 + bob, 100 + cur * 22, P.gold); }
  if (t > HIT.rows[2] + 0.4) { const s = 'NO REPEATS · UTC RESET'; text(s, 90 - textW(s) / 2, 182 - 12, P.dim); }
}
function endCard(t) {
  stadium(t, 120, true);
  if (t >= HIT.press) {
    windowBox(14, 62, 152, 76, P.ink, P.navy2);
    const b = logo(t, 74, 3, HIT.press);
    callouts.push({ id: 'logo2', text: 'RABONA', x0: b.x0 * S, y0: b.y0 * S, x1: b.x1 * S, y1: b.y1 * S });
    if (Math.floor((t - HIT.press) * 2.5) % 2 === 0) bigText('PRESS START', 90, 110, 1, P.chalk, P.ink);
    const s = 'PLAY FREE · NEW QUIZ DAILY'; text(s, 90 - textW(s) / 2, 126, P.gold, 1, P.ink);
    callouts.push({ id: 'cta', text: 'PRESS START PLAY FREE NEW QUIZ DAILY', x0: 0, y0: 108 * S, x1: W * S, y1: 134 * S });
  }
}

// ---------------- render ----------------
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tg = tmp.getContext('2d'); tg.imageSmoothingEnabled = false;
function shake(t) {
  for (const h of [HIT.commonNet, HIT.rareNet, HIT.rabonaNet, HIT.slam]) {
    const f = Math.floor((t - h) * 24); if (f < 0 || f >= 8) continue;
    const amp = h === HIT.commonNet ? [1, 1, 0, 0, 0, 0, 0, 0][f] : [3, 3, 2, 2, 1, 1, 1, 0][f];
    return [f % 2 ? -amp : amp, f % 3 === 1 ? amp : 0];
  }
  return [0, 0];
}
function mosaicAt(t) {
  for (const b of [SC.crowd1, SC.common, SC.crowd2, SC.rare, SC.crowd3, SC.rabona, SC.title]) {
    const d = Math.abs(t - b); if (d < 0.12) return 1 + Math.round(7 * (1 - d / 0.12));
  }
  return 1;
}

window.TEXTS = () => callouts.slice();

window.render = (t) => {
  callouts.length = 0;
  rect(0, 0, W, H, P.ink);
  let grey = 0, flood = null, zoom = null, flash = 0;

  if (t < SC.crowd1) {
    const cam = Math.round(120 * eio(seg(t, 0.2, 2.9)));
    stadium(t, cam, false);
  } else if (t < SC.common) crowd(t, 'messi');
  else if (t < SC.crowd2) { goalScene(t, { spec: SHOTS.common }); }
  else if (t < SC.rare) crowd(t, 'hurst');
  else if (t < SC.crowd3) { goalScene(t, { spec: SHOTS.rare }); }
  else if (t < SC.rabona) {
    crowd(t, 'vava');
    grey = HIT.grey.filter(x => t >= x).length;
    if (t >= HIT.pushIn[0]) { const { x, y } = fanAt(...HERO_FAN); zoom = { x: clamp(x - 45, 0, W - 90), y: clamp(y - 100, 0, H - 160) }; }
  } else if (t < SC.title) {
    goalScene(t, { spec: SHOTS.rabona });
    fireworks(t, HIT.rabonaNet);
    if (t < HIT.rabonaNet) grey = 4;
    else if (t < HIT.rabonaNet + 0.6) flood = { x: SHOTS.rabona.tx, y: SHOTS.rabona.ty, r: (t - HIT.rabonaNet) * 560 };
  } else if (t < SC.menu) title(t);
  else if (t < SC.end) menu(t);
  else endCard(t);

  if (zoom) { tg.clearRect(0, 0, W, H); tg.drawImage(fb, 0, 0); g.drawImage(tmp, zoom.x, zoom.y, 90, 160, 0, 0, W, H); }
  post({ mosaic: mosaicAt(t) });

  // UI on top of the scene (palette effects still apply to it)
  if (t >= SC.crowd1 && t < SC.title) questionTag();
  if (t >= SC.common && t < SC.crowd2) callout(t, HIT.commonCall, [['COMMON', 2, P.lilac], ['+10', 3, P.lilac]]);
  if (t >= SC.rare && t < SC.crowd3) callout(t, HIT.rareCall, [['RARE', 2, P.cyan], ['+30', 3, P.cyan]]);
  if (t >= SC.rabona && t < SC.title) callout(t, HIT.million, [['ONE IN A', 2, P.gold], ['MILLION', 3, P.gold], ['+100', 3, P.gold]]);
  dialog(t);

  if (t >= HIT.slam && t < HIT.slam + 0.17) flash = 0.55;
  post({ grey, flood, flash });

  const [dx, dy] = shake(t);
  out.fillStyle = P.ink; out.fillRect(0, 0, cv.width, cv.height);
  out.drawImage(fb, dx * S, dy * S, W * S, H * S);
};

document.fonts.ready.then(() => { window.READY = true; });
