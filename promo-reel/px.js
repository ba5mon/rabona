// Indexed-look pixel kit: a 180×320 framebuffer drawn only in palette colours, palette tables for the
// grey-out (luminance-mapped, gold protected), Bayer dither, an original 5×7 pixel font and outlined sprites.
export const W = 180, H = 320;

export const P = {
  ink: '#07051a', navy: '#120e2e', navy2: '#1a1540', plum: '#211a50', plum2: '#2a2263', edge: '#4a3f9e',
  dim: '#8279c4', lilac: '#d9d4ff', silver: '#b8b0e8', chalk: '#fff6e3', white: '#ffffff',
  sky0: '#0d0a24', sky1: '#1a1145', haze: '#3a1f6b', light: '#fffbe0', beam: '#5a4a9a',
  grass0: '#2f9e2a', grass1: '#3aae30', grassD: '#1f6e1c', pitch: '#7cf03d', lime: '#c6ff8a', line: '#e8ffe0',
  gold: '#ffd23f', goldD: '#c98f1a', goldL: '#fff0a0',            // protected: the player
  cyan: '#3ee6ff', cyanD: '#1a8fb0', pink: '#ff5fa2', pinkD: '#b0306a', red: '#ff4d6d', redD: '#a8233e',
  orange: '#ff9f1c', violet: '#c77dff', skin0: '#f2b58a', skin1: '#c47f52', skin2: '#7a4528', hair: '#2b1a10',
  net: '#cfd6ff', post: '#f4f4ff', grey0: '#151320', grey1: '#2c2a3a', grey2: '#555266', grey3: '#8c899c', grey4: '#c9c7d4',
};
const PROTECTED = new Set([P.gold, P.goldD, P.goldL].map(h => h.toLowerCase()));

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const key = (r, g, b) => (r << 16) | (g << 8) | b;
const PAL = Object.values(P).filter((v, i, a) => a.indexOf(v) === i).map(hex);
const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const nearest = (c, set) => { let best = set[0], bd = 1e9; for (const s of set) { const d = (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2; if (d < bd) { bd = d; best = s; } } return best; };

// Grey-out tables: step k of 4 mixes towards the colour's luminance grey, then snaps to the palette
// (step 4 snaps to the five greys only). Map by luminance with a gamma, never by rank.
const GREYS = [P.grey0, P.grey1, P.grey2, P.grey3, P.grey4].map(hex);
export const LUT = [0, 1, 2, 3, 4].map(k => {
  const m = new Map();
  for (const c of PAL) {
    const kc = key(...c);
    if (k === 0 || PROTECTED.has('#' + c.map(v => v.toString(16).padStart(2, '0')).join(''))) { m.set(kc, c); continue; }
    const g = Math.pow(lum(c), 1.25) * 255, f = k / 4;
    const mix = c.map(v => v + (g - v) * f);
    m.set(kc, nearest(mix, k === 4 ? GREYS : PAL.filter(p => !PROTECTED.has('#' + p.map(v => v.toString(16).padStart(2, '0')).join('')))));
  }
  return m;
});

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// ---------- framebuffer ----------
export const fb = document.createElement('canvas'); fb.width = W; fb.height = H;
export const g = fb.getContext('2d', { willReadFrequently: true });
g.imageSmoothingEnabled = false;
let cx = g; // current context (sprites draw offscreen)
export const setCtx = c => { cx = c; };
export const rect = (x, y, w, h, c) => { cx.fillStyle = c; cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
export const px = (x, y, c) => rect(x, y, 1, 1, c);
export function line(x0, y0, x1, y1, c, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  const o = Math.floor((w - 1) / 2);
  for (;;) { rect(x0 - o, y0 - o, w, w, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
export function disc(x, y, r, c) { x = Math.round(x); y = Math.round(y); for (let j = -r; j <= r; j++) { const h = Math.floor(Math.sqrt(r * r - j * j + r * 0.6)); rect(x - h, y + j, 2 * h + 1, 1, c); } }
export function ring(x, y, rx, ry, c) { let lx = null, ly = null; for (let a = 0; a <= 64; a++) { const t = a / 64 * Math.PI * 2, X = Math.round(x + Math.cos(t) * rx), Y = Math.round(y + Math.sin(t) * ry); if (lx !== null) line(lx, ly, X, Y, c); lx = X; ly = Y; } }
// Dithered vertical gradient between two palette colours.
export function vgrad(x, y, w, h, c0, c1) { for (let j = 0; j < h; j++) { const f = j / Math.max(1, h - 1); for (let i = 0; i < w; i++) px(x + i, y + j, f > bayer(x + i, y + j) ? c1 : c0); } }
// 50% checker fill (for light beams, shadows).
export function checker(x, y, w, h, c, phase = 0) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (((x + i + y + j + phase) & 1) === 0) px(x + i, y + j, c); }

// ---------- outlined sprites ----------
const sp = document.createElement('canvas'), sg = sp.getContext('2d', { willReadFrequently: true });
// Draw `fn` (in local coords around ox,oy inside a w×h box) on a scratch layer, add a 1-px ink outline, blit at (x,y).
export function sprite(x, y, w, h, fn, outline = P.ink) {
  sp.width = w + 2; sp.height = h + 2; sg.imageSmoothingEnabled = false; sg.clearRect(0, 0, w + 2, h + 2);
  setCtx(sg); fn(); setCtx(g);
  if (outline) {
    const id = sg.getImageData(0, 0, w + 2, h + 2), d = id.data, a = new Uint8Array((w + 2) * (h + 2));
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    const [r, gg, b] = hex(outline);
    for (let j = 0; j < h + 2; j++) for (let i = 0; i < w + 2; i++) {
      const k = j * (w + 2) + i; if (a[k]) continue;
      let n = 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < w + 2 && jj < h + 2 && a[jj * (w + 2) + ii]) n++; }
      if (n) { d[k * 4] = r; d[k * 4 + 1] = gg; d[k * 4 + 2] = b; d[k * 4 + 3] = 255; }
    }
    sg.putImageData(id, 0, 0);
  }
  g.drawImage(sp, Math.round(x) - 1, Math.round(y) - 1);
}

// ---------- original 5×7 pixel font ----------
const F = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'], D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'], J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'], L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'], Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'], '!': ['#', '#', '#', '#', '#', '.', '#'],
  '.': ['.', '.', '.', '.', '.', '.', '#'], ',': ['..', '..', '..', '..', '..', '.#', '#.'], "'": ['#', '#', '.', '.', '.', '.', '.'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'], '-': ['....', '....', '....', '####', '....', '....', '....'], '=': ['....', '....', '####', '....', '####', '....', '....'],
  ':': ['.', '#', '.', '.', '.', '#', '.'], '·': ['.', '.', '.', '#', '.', '.', '.'], '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '▼': ['#####', '.###.', '..#..', '.....', '.....', '.....', '.....'], '▶': ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
};
const norm = ch => ch === 'Á' ? 'A' : ch;
export const glyphW = ch => ch === ' ' ? 3 : (F[norm(ch)] ? F[norm(ch)][0].length : 3);
export const textW = (s, sc = 1) => { let w = 0; for (const ch of s) w += (glyphW(ch) + 1) * sc; return Math.max(0, w - sc); };
export function text(s, x, y, c, sc = 1, shadow = null) {
  if (shadow) text(s, x + sc, y + sc, shadow, sc);
  let X = Math.round(x);
  for (const ch of s) {
    const gl = F[norm(ch)];
    if (gl) for (let j = 0; j < 7; j++) for (let i = 0; i < gl[j].length; i++) if (gl[j][i] === '#') rect(X + i * sc, y + j * sc, sc, sc, c);
    if (ch === 'Á') { rect(X + 2 * sc, y - 2 * sc, sc, sc, c); rect(X + 3 * sc, y - 3 * sc, sc, sc, c); }
    X += (glyphW(ch) + 1) * sc;
  }
}
// Text with an 8-neighbour ink outline (titles, callouts). `fill` may be a function of the glyph row.
export function bigText(s, cxm, y, sc, fill, outline = P.ink, shadow = null) {
  const w = textW(s, sc) + 4, h = 7 * sc + 4 + (s.includes('Á') ? 3 * sc : 0), top = s.includes('Á') ? 3 * sc : 0;
  const x0 = Math.round(cxm - w / 2);
  const draw = () => {
    let X = 2;
    for (const ch of s) {
      const gl = F[norm(ch)];
      if (gl) for (let j = 0; j < 7; j++) for (let i = 0; i < gl[j].length; i++) if (gl[j][i] === '#') rect(X + i * sc, 2 + top + j * sc, sc, sc, typeof fill === 'function' ? fill(j) : fill);
      if (ch === 'Á') { const c = typeof fill === 'function' ? fill(0) : fill; rect(X + 2 * sc, 2 + top - 2 * sc, sc, sc, c); rect(X + 3 * sc, 2 + top - 3 * sc, sc, sc, c); }
      X += (glyphW(ch) + 1) * sc;
    }
  };
  if (shadow) sprite(x0 + sc, y - top + sc, w, h, () => { const f = fill; fill = shadow; draw(); fill = f; }, null);
  // 2-px outline: draw outlined twice (outline of outline) for weight.
  sprite(x0, y - top, w, h, draw, outline);
  return { x0, y0: y - top, x1: x0 + w, y1: y - top + h };
}
export function wrap(s, maxW) {
  const words = s.split(' '), lines = []; let cur = '';
  for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (textW(t) <= maxW) cur = t; else { lines.push(cur); cur = wd; } }
  if (cur) lines.push(cur); return lines;
}

// ---------- post: palette LUT / flood / mosaic ----------
export function post({ grey = 0, flood = null, mosaic = 1, flash = 0 }) {
  if (!grey && !flood && mosaic <= 1 && !flash) return;
  const id = g.getImageData(0, 0, W, H), d = id.data;
  const lutG = LUT[grey];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, kc = key(d[k], d[k + 1], d[k + 2]);
    let level = grey;
    if (flood) { const dist = Math.hypot(x - flood.x, y - flood.y); const p = (flood.r - dist) / 26; level = p > bayer(x, y) ? 0 : 4; }
    if (flash) level = 0;
    let c = level ? LUT[level].get(kc) : null;
    if (flash && bayer(x, y) < flash) c = hex(P.light);
    if (c) { d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; }
  }
  void lutG;
  if (mosaic > 1) {
    const m = Math.round(mosaic);
    for (let y = 0; y < H; y += m) for (let x = 0; x < W; x += m) {
      const s = (y * W + x) * 4;
      for (let j = 0; j < m && y + j < H; j++) for (let i = 0; i < m && x + i < W; i++) { const k = ((y + j) * W + x + i) * 4; d[k] = d[s]; d[k + 1] = d[s + 1]; d[k + 2] = d[s + 2]; }
    }
  }
  g.putImageData(id, 0, 0);
}
