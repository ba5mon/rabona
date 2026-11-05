import "server-only";

const SPECIAL: Record<string, string> = {
  ø: "o", Ø: "o", ß: "ss", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ł: "l", Ł: "l",
  đ: "d", Đ: "d", ı: "i", ð: "d", þ: "th",
};

// Tokens that carry no meaning when comparing names ("FC Barcelona" == "Barcelona").
const DROP_TOKENS = new Set(["fc", "cf", "afc", "the", "football", "club"]);

export function normalize(input: string): string {
  let s = input.trim();
  s = s.replace(/[øØßæÆœŒłŁđĐıðþ]/g, (c) => SPECIAL[c] ?? c);
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.toLowerCase();
  s = s.replace(/&/g, " and ");
  s = s.replace(/['’`´]/g, "");
  s = s.replace(/[^a-z0-9]+/g, " ");
  const tokens = s.split(" ").filter((t) => t && !DROP_TOKENS.has(t));
  return tokens.join(" ");
}

export function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Array(b.length + 1);
  let cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/**
 * Typo tolerance scales with length: one slip from 4 letters ("ajac" → Ajax), two from 9. Three letters and
 * fewer must be exact. A typo is only corrected when the input isn't itself another real name (see matcher).
 */
export function allowedDistance(len: number): number {
  if (len < 4) return 0;
  if (len < 9) return 1;
  return 2;
}

// ---------------- How names sound ----------------

/**
 * A rough "sounds like" code for a normalized name, tuned for football names from many languages, so a name written
 * the way it sounds still finds the real one: "shwainstiger" ≈ "schweinsteiger", "chezny" ≈ "szczesny",
 * "mkitarian" ≈ "mkhitaryan", "inyesta" ≈ "iniesta", "jugovich" ≈ "jugovic". Used only to suggest an answer
 * ("Did you mean …?"), never to accept one silently.
 */
export function soundKey(n: string): string {
  return n.split(" ").filter(Boolean).map(soundWord).join(" ");
}

function soundWord(w: string): string {
  let s = w;
  s = s.replace(/(v|w)?itch$|(v|w)?ich$|(v|w)?ic$/, (m) => (m.startsWith("v") || m.startsWith("w") ? "v" : "") + "ich"); // -vić, -vich, -vitch
  s = s.replace(/(ai|ei)ch/g, "$1k");                     // German "ei-ch" said as k: Schmeichel ≈ Shmaikel
  s = s.replace(/^e?m(?=b|p)/, "m").replace(/(ay|ai|ey|ee|e|é)$/, "e");   // French: Mbappé ≈ Embapay
  s = s.replace(/szcz/g, "$").replace(/tsch|tch/g, "%").replace(/sch|sh|sz|ss?j/g, "$").replace(/cz|ch|tx/g, "%");
  s = s.replace(/dzh|dj|zh/g, "j").replace(/ph/g, "f").replace(/th/g, "t").replace(/kh|gh/g, (m) => m[0]);
  s = s.replace(/ck|qu|q/g, "k").replace(/x/g, "ks").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k");
  s = s.replace(/w/g, "v").replace(/tz|ts|z/g, "s");
  s = s.replace(/ou|oo/g, "u").replace(/ae|ai|ay|ei|ey/g, "ai").replace(/oe/g, "e").replace(/ue/g, "u").replace(/ie|ye/g, "ie");
  s = s.replace(/j/g, "i").replace(/y/g, "i").replace(/h/g, "");
  s = s.replace(/(.)\1+/g, "$1");                       // double letters
  return s.replace(/\$/g, "sh").replace(/%/g, "ch");
}

const VOWELS = new Set("aeiouy");
const KEYBOARD = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const KEY_POS = new Map<string, [number, number]>();
KEYBOARD.forEach((row, r) => [...row].forEach((ch, c) => KEY_POS.set(ch, [r, c])));
function nearKeys(a: string, b: string): boolean {
  const p = KEY_POS.get(a), q = KEY_POS.get(b);
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
}

/**
 * Edit distance that counts the mistakes people really make as smaller ones: a swapped pair of letters ("iensta")
 * costs 1 like any slip, a wrong vowel ("Ibrahimovec") or a neighbouring key ("Modroc") costs half, and a doubled or
 * undoubled letter ("Gerrrard", "Kane" for "Kanne") costs half. Returns max + 1 when it's clearly further.
 */
export function typoCost(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max * 2) return max + 1;
  const n = a.length, m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= m; j++) {
      const x = a[i - 1], y = b[j - 1];
      const sub = x === y ? 0 : (VOWELS.has(x) && VOWELS.has(y)) || nearKeys(x, y) ? 0.5 : 1;
      const del = i > 1 && a[i - 2] === x ? 0.5 : 1;     // dropping a doubled letter
      const ins = j > 1 && b[j - 2] === y ? 0.5 : 1;     // adding a doubled letter
      let v = Math.min(d[i - 1][j] + del, d[i][j - 1] + ins, d[i - 1][j - 1] + sub);
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, d[i - 2][j - 2] + 1); // swapped pair
      d[i][j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
  }
  return d[n][m];
}
