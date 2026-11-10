/**
 * DAILY GOLAZO's rules and questions (client side while it's a locked preview; see src/server/golazo.ts).
 * Three runs a day, five questions a run, 20 seconds a question. Right: 100 + up to 100 for speed. Wrong (or out of
 * time): −50 and the spare heart, but you keep the ball; the second wrong answer gets you tackled. The goal: +250.
 * The day's runs are picked from the pool by the UTC date, and the day's progress is kept on the device.
 */
export interface Question { topic: string; q: string; a: string; alt: string[] }
export type Run = Question[];
export type Result = "beat" | "miss" | "out";
export interface RunRecord { run: number; score: number; res: Result[]; goal: boolean; time: number }
export interface DayRecord { runs: RunRecord[] }

// ---------- the question pool: five a run, easiest at the halfway line, hardest at the box (samples) ----------
export const RUNS: Run[] = [
  [
    { topic: "WORLD CUP", q: "Which country won the 2010 World Cup?", a: "Spain", alt: ["espana"] },
    { topic: "PREMIER LEAGUE", q: "Which club won the 2015–16 Premier League as 5000–1 outsiders?", a: "Leicester City", alt: ["leicester", "lcfc", "the foxes"] },
    { topic: "WORLD CUP", q: "Who scored the winning goal in the 2010 World Cup final?", a: "Andrés Iniesta", alt: ["iniesta", "andres iniesta"] },
    { topic: "CHAMPIONS LEAGUE", q: "Which club won the 2004 Champions League under José Mourinho?", a: "Porto", alt: ["fc porto"] },
    { topic: "EUROS", q: "Who scored the winning goal in the Euro 2016 final?", a: "Éder", alt: ["eder", "ederzito"] },
  ],
  [
    { topic: "CLUBS", q: "Which club is nicknamed \"The Old Lady\"?", a: "Juventus", alt: ["juve", "la vecchia signora"] },
    { topic: "PREMIER LEAGUE", q: "Who managed Arsenal's unbeaten 2003–04 \"Invincibles\"?", a: "Arsène Wenger", alt: ["wenger", "arsene wenger", "arsene"] },
    { topic: "EUROS", q: "Which country won Euro 2004?", a: "Greece", alt: ["hellas"] },
    { topic: "WORLD CUP", q: "Who scored the winning goal in the 2014 World Cup final?", a: "Mario Götze", alt: ["gotze", "goetze", "mario gotze", "mario goetze"] },
    { topic: "BALLON D'OR", q: "Who is the only goalkeeper to win the Ballon d'Or?", a: "Lev Yashin", alt: ["yashin", "lev jashin", "jashin"] },
  ],
  [
    { topic: "WORLD CUP", q: "Which country won the first World Cup, in 1930?", a: "Uruguay", alt: [] },
    { topic: "PREMIER LEAGUE", q: "Who is the Premier League's all-time top scorer?", a: "Alan Shearer", alt: ["shearer"] },
    { topic: "CHAMPIONS LEAGUE", q: "Who scored Man United's winner in the 1999 Champions League final?", a: "Ole Gunnar Solskjær", alt: ["solskjaer", "solskjer", "ole gunnar solskjaer", "ole"] },
    { topic: "BALLON D'OR", q: "Who won the 2018 Ballon d'Or, ending ten years of Messi and Ronaldo?", a: "Luka Modrić", alt: ["modric", "luka modric"] },
    { topic: "EUROS", q: "Whose chipped penalty won the Euro 1976 final shootout for Czechoslovakia?", a: "Antonín Panenka", alt: ["panenka", "antonin panenka"] },
  ],
  [
    { topic: "WORLD CUP", q: "Which country hosted the 2014 World Cup?", a: "Brazil", alt: ["brasil"] },
    { topic: "CLUBS", q: "Which club plays its home games at the Camp Nou?", a: "Barcelona", alt: ["barca", "fc barcelona"] },
    { topic: "WORLD CUP", q: "Who won the Golden Boot at the 2018 World Cup?", a: "Harry Kane", alt: ["kane"] },
    { topic: "TRANSFERS", q: "Which club did Cristiano Ronaldo join from Manchester United in 2009?", a: "Real Madrid", alt: ["madrid", "real"] },
    { topic: "EUROS", q: "Which country won Euro 1992 after being called up to replace Yugoslavia?", a: "Denmark", alt: ["danmark"] },
  ],
  [
    { topic: "WORLD CUP", q: "Which country won the 2022 World Cup?", a: "Argentina", alt: [] },
    { topic: "LEGENDS", q: "Who scored the \"Hand of God\" goal?", a: "Diego Maradona", alt: ["maradona", "diego"] },
    { topic: "CLUBS", q: "Which German club plays at the Allianz Arena?", a: "Bayern Munich", alt: ["bayern", "fc bayern", "bayern munchen", "bayern muenchen"] },
    { topic: "CHAMPIONS LEAGUE", q: "Which club came back from 3–0 down at half-time to win the 2005 Champions League final?", a: "Liverpool", alt: ["lfc"] },
    { topic: "AFRICA CUP", q: "Which country won the 2004 Africa Cup of Nations on home soil?", a: "Tunisia", alt: ["tunisie"] },
  ],
  [
    { topic: "LEGENDS", q: "Which country did Zinedine Zidane play for?", a: "France", alt: [] },
    { topic: "MANAGERS", q: "Who managed Manchester United from 1986 to 2013?", a: "Alex Ferguson", alt: ["ferguson", "sir alex", "sir alex ferguson", "fergie"] },
    { topic: "CHAMPIONS LEAGUE", q: "Which club won the 2021 Champions League final?", a: "Chelsea", alt: ["cfc"] },
    { topic: "BALLON D'OR", q: "Who won the 2007 Ballon d'Or?", a: "Kaká", alt: ["kaka"] },
    { topic: "WORLD CUP", q: "Who scored a hat-trick in the 1966 World Cup final?", a: "Geoff Hurst", alt: ["hurst", "geoffrey hurst"] },
  ],
  [
    { topic: "EUROS", q: "Which country won Euro 2020, played in 2021?", a: "Italy", alt: ["italia"] },
    { topic: "CLUBS", q: "Which Italian club is nicknamed the Rossoneri?", a: "AC Milan", alt: ["milan"] },
    { topic: "CHAMPIONS LEAGUE", q: "Which Dutch club won the 1995 Champions League?", a: "Ajax", alt: ["afc ajax"] },
    { topic: "MANAGERS", q: "Who managed Leicester City to the 2015–16 Premier League title?", a: "Claudio Ranieri", alt: ["ranieri"] },
    { topic: "CHAMPIONS LEAGUE", q: "Who scored the winning penalty for Chelsea in the 2012 Champions League final?", a: "Didier Drogba", alt: ["drogba"] },
  ],
];

export const SECONDS = 20, RUNS_A_DAY = 3, PER_RUN = 5;
export const BEAT = 100, SPEED = 100, GOAL = 250, MISS = 50, SPARE = 1;
export const speedBonus = (secs: number) => Math.round(SPEED * Math.max(0, SECONDS - secs) / SECONDS);

// ---------- today: three runs from the pool, picked by the date (UTC) ----------
const EPOCH = Date.UTC(2026, 10, 9);
/** Day 1 is 9 Nov 2026 (UTC). `shift` moves it for testing (?day=N). */
export const dayNumber = (now = Date.now(), shift = 0) => Math.max(1, Math.floor((now - EPOCH) / 864e5) + 1 + shift);
export const todaysRuns = (dayNo: number) => [0, 1, 2].map((i) => (3 * (dayNo - 1) + i) % RUNS.length);
/** When the next day's runs unlock (00:00 UTC). */
export const nextDayAt = (dayNo: number) => EPOCH + dayNo * 864e5;
const key = (dayNo: number) => `daily-golazo:${dayNo}`;
export function loadDay(dayNo: number): DayRecord {
  try {
    const d = JSON.parse(localStorage.getItem(key(dayNo)) ?? "null") as DayRecord | null;
    return d && Array.isArray(d.runs) ? d : { runs: [] };
  } catch { return { runs: [] }; }
}
export function saveDay(dayNo: number, d: DayRecord) {
  try { localStorage.setItem(key(dayNo), JSON.stringify(d)); } catch { /* no storage: the day just isn't remembered */ }
}
export function resetDay(dayNo: number) {
  try { localStorage.removeItem(key(dayNo)); } catch { /* no storage */ }
}

// ---------- answer matching: the same corrector as DAILY RABONA (src/server/kb/normalize.ts and matcher.ts) ----------
// Accents, case, punctuation and "FC"/"the" don't matter. Typos are measured the way people make them: a wrong vowel
// or a neighbouring key costs half, a doubled or dropped double letter costs half, a swapped pair costs one. Up to a
// third of the letters can be off ("Furgeson", "Lewandoski", "Inesta"); a name written the way it sounds counts too
// ("Solsker"). A surname alone is enough for a person ("Ferguson"). Three letters or fewer must be exact.
// In DAILY RABONA close spellings ask "Did you mean …?"; here there's one answer, so a close one just counts.
const SPECIAL: Record<string, string> = { ø: "o", Ø: "o", ß: "ss", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ł: "l", Ł: "l", đ: "d", Đ: "d", ı: "i", ð: "d", þ: "th" };
const DROP_TOKENS = new Set(["fc", "cf", "afc", "the", "football", "club"]);
export function normalize(input: string): string {
  let s = input.trim().replace(/[øØßæÆœŒłŁđĐıðþ]/g, (c) => SPECIAL[c] ?? c);
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’`´]/g, "").replace(/[^a-z0-9]+/g, " ");
  return s.split(" ").filter((t) => t && !DROP_TOKENS.has(t)).join(" ");
}
function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j), cur: number[] = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i; let rowMin = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); rowMin = Math.min(rowMin, cur[j]); }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}
const VOWELS = new Set("aeiouy"), KEY_POS = new Map<string, [number, number]>();
["qwertyuiop", "asdfghjkl", "zxcvbnm"].forEach((row, r) => [...row].forEach((ch, c) => KEY_POS.set(ch, [r, c])));
const nearKeys = (a: string, b: string) => { const p = KEY_POS.get(a), q = KEY_POS.get(b); return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1; };
function typoCost(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max * 2) return max + 1;
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= m; j++) {
      const x = a[i - 1], y = b[j - 1];
      const sub = x === y ? 0 : (VOWELS.has(x) && VOWELS.has(y)) || nearKeys(x, y) ? 0.5 : 1;
      const del = i > 1 && a[i - 2] === x ? 0.5 : 1, ins = j > 1 && b[j - 2] === y ? 0.5 : 1;
      let v = Math.min(d[i - 1][j] + del, d[i][j - 1] + ins, d[i - 1][j - 1] + sub);
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v; if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
  }
  return d[n][m];
}
function soundWord(w: string): string {
  let s = w;
  s = s.replace(/(v|w)?itch$|(v|w)?ich$|(v|w)?ic$/, (m) => (m.startsWith("v") || m.startsWith("w") ? "v" : "") + "ich");
  s = s.replace(/(ai|ei)ch/g, "$1k").replace(/^e?m(?=b|p)/, "m").replace(/(ay|ai|ey|ee|e|é)$/, "e");
  s = s.replace(/szcz/g, "$").replace(/tsch|tch/g, "%").replace(/sch|sh|sz|ss?j/g, "$").replace(/cz|ch|tx/g, "%");
  s = s.replace(/dzh|dj|zh/g, "j").replace(/ph/g, "f").replace(/th/g, "t").replace(/kh|gh/g, (m) => m[0]);
  s = s.replace(/ck|qu|q/g, "k").replace(/x/g, "ks").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k");
  s = s.replace(/w/g, "v").replace(/tz|ts|z/g, "s");
  s = s.replace(/ou|oo/g, "u").replace(/ae|ai|ay|ei|ey/g, "ai").replace(/oe/g, "e").replace(/ue/g, "u").replace(/ie|ye/g, "ie");
  s = s.replace(/j/g, "i").replace(/y/g, "i").replace(/h/g, "").replace(/(.)\1+/g, "$1");
  return s.replace(/\$/g, "sh").replace(/%/g, "ch");
}
const soundKey = (n: string) => n.split(" ").filter(Boolean).map(soundWord).join(" ");
// words that don't name anyone on their own ("City" isn't Leicester City)
const NOT_A_NAME = new Set(["city", "united", "town", "real", "athletic", "sporting", "inter", "de", "da", "van", "von", "di", "dos", "sir", "jr"]);
// Like DAILY RABONA, a typed name that is itself a real name is never read as a typo ("Iraq" isn't Iran): every
// answer in the pool, plus common countries, clubs and players.
const KNOWN = new Set([...RUNS.flat().flatMap((x) => [x.a, ...x.alt]), "England", "Germany", "Netherlands", "Holland", "Portugal", "Belgium", "Croatia",
  "Sweden", "Norway", "Poland", "Russia", "Turkey", "Mexico", "Chile", "Colombia", "Peru", "Paraguay", "Ecuador", "Japan", "Korea", "Iran", "Iraq",
  "Morocco", "Egypt", "Nigeria", "Ghana", "Senegal", "Cameroon", "Algeria", "Ivory Coast", "Wales", "Scotland", "Ireland", "Austria", "Switzerland",
  "Czech Republic", "Serbia", "Ukraine", "Australia", "USA", "Canada", "Haiti", "Arsenal", "Tottenham", "Spurs", "Everton", "Manchester City",
  "Man City", "Newcastle", "Aston Villa", "West Ham", "Atletico Madrid", "Atletico", "Sevilla", "Valencia", "Inter", "Inter Milan", "Roma", "Lazio",
  "Napoli", "Dortmund", "Borussia Dortmund", "Leverkusen", "Benfica", "Celtic", "Rangers", "Marseille", "Lyon", "PSG", "Monaco", "Kanté", "Kante",
  "Hazard", "Eden", "Messi", "Ronaldo", "Neymar", "Mbappé", "Henry", "Kaiser", "Klopp", "Guardiola", "Mourinho", "Zidane", "Pele", "Puskas",
  "Cruyff", "Beckham", "Rooney", "Gerrard", "Lampard", "Terry", "Torres", "Villa", "Xavi", "Ramos", "Muller", "Klose", "Lahm", "Kroos", "Pirlo",
  "Totti", "Buffon", "Maldini", "Baggio", "Rossi", "Hurst", "Banks", "Moore", "Charlton", "Best", "Law", "Eusebio", "Figo", "Rivaldo", "Ronaldinho",
  "Rivaldo", "Romario", "Bebeto", "Cafu", "Kahn", "Neuer", "Casillas", "Iker", "Lineker", "Owen", "Vardy", "Mahrez", "Salah", "Mane", "Drogba",
  "Eto'o", "Weah", "Kane", "Son", "Bale", "Suarez", "Cavani", "Forlan", "Batistuta", "Crespo", "Riquelme", "Tevez", "Aguero", "Di Maria"].map(normalize));
export function isRight(item: Question, typed: string): boolean {
  const n = normalize(typed); if (!n || n.length > 80) return false;
  const keys = [...new Set([item.a, ...item.alt].map(normalize).filter(Boolean))];
  // a surname alone counts for a person (the last word of the full name, if it's a real name)
  const last = normalize(item.a).split(" ").pop() ?? "";
  const names = normalize(item.a).includes(" ") && last.length >= 4 && !NOT_A_NAME.has(last) ? [...keys, last] : keys;
  if (names.includes(n)) return true;
  if (KNOWN.has(n)) return false;                                                   // a real name, just not this one
  if (keys.some((k) => k.split(" ").length > 1 && k.split(" ").every((t) => n.split(" ").includes(t)))) return true;   // "Sir Alex Ferguson OBE"
  if (n.replace(/ /g, "").length <= 3) return false;
  // close spellings of the whole name or the surname: up to a third of the letters off
  // (short names, under six letters, only forgive a wrong vowel or a neighbouring key: "Eden" isn't "Eder")
  const limitOf = (a: string, k: string) => (k.length < 6 ? 0.5 : Math.max(1, Math.floor(Math.max(k.length, a.length) / 3)));
  const swapped = (a: string, k: string) => a.length === k.length && [...a].some((_, i) => i + 1 < a.length && a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2) === k);   // "Spian"
  const close = (a: string, k: string) => k.length >= 3 && (typoCost(a, k, limitOf(a, k)) <= limitOf(a, k) || swapped(a, k));
  if (names.some((k) => close(n, k))) return true;
  // a close surname inside a longer input ("alex furgeson", "harry kain")
  const words = n.split(" ").filter((w) => w.length >= 4);
  // (the other words must belong to the same name: "Inter Milan" isn't AC Milan)
  const full = keys.flatMap((k) => k.split(" "));
  const fits = (w: string) => ["sir", "mr", "de", "da", "van"].includes(w) || full.some((t) => t === w || (t.length >= 4 && close(w, t)));
  if (words.length > 1 && n.split(" ").every(fits) && names.some((k) => !k.includes(" ") && k.length >= 4 && words.some((w) => close(w, k)))) return true;
  // the way it sounds: the same, or one sound off for longer names
  const sn = soundKey(n);
  if (sn.replace(/ /g, "").length < 4) return false;
  const within = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && levenshtein(a, b, 1) <= 1);
  return names.some((k) => k.length >= 4 && within(soundKey(k), sn));
}
