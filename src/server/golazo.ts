import "server-only";
import { createHash } from "node:crypto";
import { isActive } from "./access";
import { addDays, dateKey } from "./daily";
import { isAdmin } from "./http";
import { CONFIRM_MS, GameError, ensurePlayer } from "./service";
import { mutate, read, type GolazoRec, type GolazoRunRec } from "./store";
import { holderBadges } from "./awards";
import { levenshtein, normalize, soundKey, typoCost } from "./kb/normalize";
import { GLOBAL_ALIASES } from "./kb/aliases";
import { arabicKey, arabicKeyBare, otherNames } from "./kb/names-i18n";
import { lookFrom, type Look } from "@/lib/store-items";
import type { AwardKind } from "./store";
import BANK from "./golazo-questions.json";

/**
 * DAILY GOLAZO: three runs a day, five questions a run. Each right answer dribbles you past a defender, beat all
 * five and you shoot. Everything that counts happens here, so scores can't be faked: the server picks the day's
 * questions, sends them one at a time (the answer only after you've answered), times each one and checks it.
 *
 * Scoring: right = 100 + up to 100 for speed (all of it for an instant answer, none at 20 s); wrong or out of time
 * = −50 and the spare heart, but you keep the ball; the second wrong answer gets you tackled and ends the run;
 * the goal = +250. A run never scores below 0. The day's score is the sum of its runs.
 *
 * Locked ("coming soon") for players until GOLAZO_OPEN=on or GOLAZO_OPEN_AT on Render; admins can always play it to
 * test. Runs played while it's locked are marked `test` and don't show on the tables once it opens.
 */
/**
 * It opens with GOLAZO_OPEN=on (right away), or by itself at GOLAZO_OPEN_AT (an ISO date-time such as
 * 2026-11-15T00:00:00Z), with a countdown on the menu card and the "coming soon" page until then.
 */
const OPEN_AT = Date.parse(process.env.GOLAZO_OPEN_AT ?? "");
if (process.env.GOLAZO_OPEN_AT && !Number.isFinite(OPEN_AT)) {
  console.warn(`[rabona] GOLAZO_OPEN_AT "${process.env.GOLAZO_OPEN_AT}" isn't a date-time (use e.g. 2026-11-15T00:00:00Z); ignored`);
}
export const golazoOpen = (now = Date.now()) =>
  (process.env.GOLAZO_OPEN ?? "").toLowerCase() === "on" || (Number.isFinite(OPEN_AT) && now >= OPEN_AT);

/** Who may play, and when it opens if it hasn't (`opensIn` by the server's clock, so a visitor's wrong clock doesn't matter). */
export async function golazoAccess(): Promise<{ open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null }> {
  const now = Date.now(), open = golazoOpen(now), scheduled = !open && Number.isFinite(OPEN_AT);
  return { open, admin: await isAdmin(), opensAt: scheduled ? new Date(OPEN_AT).toISOString() : null, opensIn: scheduled ? OPEN_AT - now : null };
}
async function requireGolazo() {
  if (golazoOpen() || (await isAdmin())) return;
  throw new GameError(403, "DAILY GOLAZO is coming soon.");
}

export const SECONDS = 20, RUNS_A_DAY = 3, PER_RUN = 5;
const BEAT = 100, SPEED = 100, GOAL = 250, MISS = 50, SPARE = 1;
const GRACE_MS = 2500; // network and typing slack before an answer counts as out of time
const ANIM_MS = 1700;  // the next question's clock starts after the dribble on the pitch has played
const speedBonus = (secs: number) => Math.round(SPEED * Math.max(0, SECONDS - secs) / SECONDS);

// ---------- the questions ----------
interface Question { id: string; topic: string; q: string; a: string; alt: string[]; person: boolean }
const QUESTIONS = BANK as Question[];
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
/**
 * Taken out of the rotation (owner, 15 Nov 2026): Laws-of-the-Game trivia nobody can answer in 20 seconds (law
 * numbers, the year IFAB was founded, referee jargon). They stay in the bank so runs already played still show them.
 */
const RETIRED = new Set(["law-18", "law-22", "law-23", "law-43", "law-52", "law-60", "law-79", "law-98",
  ...Array.from({ length: 18 }, (_, i) => `law-${61 + i}`)]);
/**
 * The order questions come in: a fixed shuffle of the bank (by a hash of each id), so it never depends on how the
 * bank is listed, and a day takes the next 15. The bank lasts about 53 days before it starts again.
 */
const ORDER = QUESTIONS.filter((q) => !RETIRED.has(q.id)).sort((a, b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id)).map((q) => q.id);
function hash(s: string) { return createHash("sha1").update(`golazo:${s}`).digest().readUInt32BE(0); }
/**
 * Day 1 is launch day: 15 Nov 2026 (UTC) unless GOLAZO_START (YYYY-MM-DD) on Render says otherwise, so no questions
 * are used up before players get them. Days before it (admins testing while it's locked) are numbered 0, −1, … and
 * take their questions from the far end of the shuffle, which players won't reach for about 50 days.
 */
const START_DAY = /^\d{4}-\d{2}-\d{2}$/.test(process.env.GOLAZO_START ?? "") ? process.env.GOLAZO_START! : "2026-11-15";
export const dayNumber = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${START_DAY}T00:00:00Z`)) / 864e5) + 1;
function runQuestions(day: string, run: number): string[] {
  const n = ORDER.length, start = ((((dayNumber(day) - 1) * RUNS_A_DAY * PER_RUN + run * PER_RUN) % n) + n) % n;
  return Array.from({ length: PER_RUN }, (_, i) => ORDER[(start + i) % n]);
}

// ---------- answer matching: DAILY RABONA's corrector (kb/normalize.ts), one right answer per question ----------
// Accents, case, punctuation and "FC"/"the" don't matter; wrong vowels, neighbouring keys and doubled letters cost
// half a slip; up to a third of the letters can be off; a name written the way it sounds counts; a surname alone
// counts for a person. A typed name that is itself another real answer is never read as a typo ("France" isn't
// Greece). A spelling a little further off gets a "Did you mean …?" (nearAnswer below), like DAILY RABONA.
const NOT_A_NAME = new Set(["city", "united", "town", "real", "athletic", "sporting", "inter", "de", "da", "van", "von", "di", "dos", "sir", "jr"]);
const KNOWN = new Set([...QUESTIONS.flatMap((q) => [q.a, ...q.alt]), "England", "Germany", "Netherlands", "Holland", "Portugal", "Belgium", "Croatia",
  "Sweden", "Norway", "Poland", "Russia", "Turkey", "Mexico", "Chile", "Colombia", "Peru", "Paraguay", "Ecuador", "Japan", "Korea", "Iran", "Iraq",
  "Morocco", "Egypt", "Nigeria", "Ghana", "Senegal", "Cameroon", "Algeria", "Ivory Coast", "Wales", "Scotland", "Ireland", "Austria", "Switzerland",
  "Serbia", "Ukraine", "Australia", "USA", "Canada", "Haiti", "Arsenal", "Tottenham", "Spurs", "Everton", "Manchester City", "Man City",
  "Newcastle", "Aston Villa", "West Ham", "Atletico Madrid", "Atletico", "Sevilla", "Valencia", "Inter", "Inter Milan", "Roma", "Lazio", "Napoli",
  "Dortmund", "Leverkusen", "Benfica", "Celtic", "Rangers", "Marseille", "Lyon", "PSG", "Monaco", "Kante", "Hazard", "Eden", "Messi", "Ronaldo",
  "Neymar", "Mbappe", "Henry", "Klopp", "Guardiola", "Mourinho", "Zidane", "Pele", "Puskas", "Cruyff", "Beckham", "Rooney", "Gerrard", "Lampard",
  "Terry", "Torres", "Villa", "Xavi", "Ramos", "Muller", "Klose", "Kroos", "Pirlo", "Totti", "Buffon", "Maldini", "Baggio", "Rossi", "Hurst",
  "Banks", "Moore", "Charlton", "Best", "Law", "Eusebio", "Figo", "Rivaldo", "Ronaldinho", "Romario", "Cafu", "Kahn", "Neuer", "Casillas",
  "Lineker", "Owen", "Vardy", "Salah", "Mane", "Drogba", "Weah", "Kane", "Bale", "Suarez", "Cavani", "Batistuta", "Aguero"].map(normalize).flatMap(core));
/** "A corner kick" also takes "corner kick" and "corner"; "An indirect free kick" also "indirect free kick" and "indirect". */
function core(k: string): string[] {
  const bare = k.replace(/^(a|an) /, "");
  const short = bare.includes(" ") ? bare.replace(/ (free )?kick$/, "") : bare;
  return [...new Set([k, ...[bare, short].filter((x) => x.length >= 2)])];
}
/**
 * Every way of writing a question's answer: its own spellings, plus DAILY RABONA's nicknames (kb/aliases.ts: "Juve",
 * "Spurs", "Holland") and its names in the players' languages (kb/names-i18n.ts: "Bayern Múnich", "يوفنتوس").
 */
const SPELLINGS = new Map<string, { latin: string[]; arabic: Set<string> }>();
const ALIAS_BY_KEY = new Map(Object.entries(GLOBAL_ALIASES).map(([k, v]) => [normalize(k), v]));
// Golazo's Germany questions are about unified Germany (2006, 2014, Euro 96), so "West Germany" isn't a name for it here.
const NOT_HERE = new Set(["west germany", "frg"]);
function spellings(item: Question) {
  let hit = SPELLINGS.get(item.id);
  if (!hit) {
    // Arabic words in `alt` ("اثنين" for "Both") are kept apart: they're matched letter for letter below
    const isAr = (a: string) => /[\u0600-\u06ff]/.test(a);
    const own = [item.a, ...item.alt].filter((a) => !isAr(a));
    const other = own.map((a) => otherNames(a));
    other.push({ latin: [], arabic: item.alt.filter(isAr) });
    hit = {
      // a nickname the question itself gives away ("nicknamed Die Mannschaft") isn't an answer to it
      latin: [...new Set([...own, ...[...own.flatMap((a) => ALIAS_BY_KEY.get(normalize(a)) ?? []), ...other.flatMap((o) => o.latin)]
        .filter((x) => !NOT_HERE.has(normalize(x)) && !normalize(item.q).includes(normalize(x)))])],
      arabic: new Set(other.flatMap((o) => o.arabic).flatMap((a) => [arabicKey(a), arabicKeyBare(a)]).filter(Boolean)),
    };
    SPELLINGS.set(item.id, hit);
  }
  return hit;
}
const PARTICLES = new Set(["de", "del", "della", "der", "di", "da", "dos", "das", "van", "von", "le", "la", "ten", "ter"]);
export function isRight(item: Question, typed: string): boolean {
  const all = spellings(item);
  // an answer's Arabic name, typed whole
  if (/[\u0600-\u06ff]/.test(typed) && (all.arabic.has(arabicKey(typed)) || all.arabic.has(arabicKeyBare(typed)))) return true;
  // the exact answer always counts, even one the cleaner empties ("The AFC": "afc" is dropped as a club suffix)
  const plain = (s: string) => s.toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)) // Arabic digits: ٢ = 2
    .replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]/g, "");
  if (plain(typed) && all.latin.some((a) => plain(a) === plain(typed))) return true;
  const n = normalize(typed); if (!n || n.length > 80) return false;
  const keys = [...new Set(all.latin.map(normalize).filter(Boolean).flatMap(core))];
  const full = normalize(item.a), toks = full.split(" "), last = toks[toks.length - 1] ?? "";
  // a surname alone counts for a person: the last word of their name, and with its particles ("del Bosque",
  // "van Marwijk", "de Boer") as people usually say it
  let s0 = toks.length - 1; while (s0 > 1 && PARTICLES.has(toks[s0 - 1])) s0--;
  const surname = toks.slice(s0).join(" ");
  const names = item.person && full.includes(" ") && last.length >= 4 && !NOT_A_NAME.has(last) ? [...keys, last, ...(surname !== last ? [surname] : [])] : keys;
  if (names.includes(n)) return true;
  if (KNOWN.has(n)) return false;                                                  // a real name, just not this one
  if (keys.some((k) => k.split(" ").length > 1 && k.split(" ").every((t) => n.split(" ").includes(t)))) return true; // "Sir Alex Ferguson OBE"
  if (n.replace(/ /g, "").length <= 3 || /^\d[\d ]*$/.test(n)) return false;      // short answers and numbers must be exact
  // close spellings: up to a third of the letters; names under six letters only forgive a vowel, a neighbouring key
  // or a swapped pair ("Eden" isn't "Eder")
  const limitOf = (a: string, k: string) => (k.length < 6 ? 0.5 : Math.max(1, Math.floor(Math.max(k.length, a.length) / 3)));
  const swapped = (a: string, k: string) => a.length === k.length && [...a].some((_, i) => i + 1 < a.length && a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2) === k);
  const close = (a: string, k: string) => k.length >= 3 && !/\d/.test(k) && (typoCost(a, k, limitOf(a, k)) <= limitOf(a, k) || swapped(a, k));
  if (names.some((k) => close(n, k))) return true;
  // a close surname inside a longer input ("alex furgeson"), as long as the other words belong to the same name
  const words = n.split(" ").filter((w) => w.length >= 4);
  const parts = keys.flatMap((k) => k.split(" "));
  const fits = (w: string) => ["sir", "mr", "de", "da", "van"].includes(w) || parts.some((t) => t === w || (t.length >= 4 && close(w, t)));
  if (words.length > 1 && n.split(" ").every(fits) && names.some((k) => !k.includes(" ") && k.length >= 4 && words.some((w) => close(w, k)))) return true;
  // the way it sounds: the same, or one sound off for longer names
  const sn = soundKey(n);
  if (sn.replace(/ /g, "").length < 4) return false;
  const within = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && levenshtein(a, b, 1) <= 1);
  return names.some((k) => k.length >= 4 && !/\d/.test(k) && within(soundKey(k), sn));
}

/**
 * A typed answer that isn't right but is close enough to ask "Did you mean …?" ("Spin" for Spain): the answer it
 * most likely means, or null. Looser than isRight (a full slip in a short name, up to a third of the letters in a
 * longer one, a sound off), but never for another real name ("France" isn't Greece), a number or a very short input.
 */
export function nearAnswer(item: Question, typed: string): string | null {
  if (/[\u0600-\u06ff]/.test(typed) || isRight(item, typed)) return null;
  const n = normalize(typed);
  if (!n || n.length > 80 || KNOWN.has(n) || n.replace(/ /g, "").length < 3 || /\d/.test(n)) return null;
  const keys = [...new Set(spellings(item).latin.map(normalize).filter(Boolean).flatMap(core))];
  const toks = normalize(item.a).split(" "), last = toks[toks.length - 1] ?? "";
  const names = item.person && toks.length > 1 && last.length >= 4 && !NOT_A_NAME.has(last) ? [...keys, last] : keys;
  const limitOf = (a: string, k: string) => Math.max(1, Math.floor(Math.max(k.length, a.length) / 3));
  const near = (a: string, k: string) => k.length >= 4 && !/\d/.test(k) && typoCost(a, k, limitOf(a, k)) <= limitOf(a, k);
  if (names.some((k) => near(n, k))) return item.a;
  // a close surname inside a longer input ("alex fergusin")
  if (n.includes(" ") && names.some((k) => !k.includes(" ") && k.length >= 5 && n.split(" ").some((w) => w.length >= 4 && near(w, k)))) return item.a;
  // the way it sounds, one sound off
  const sn = soundKey(n);
  if (sn.replace(/ /g, "").length < 3) return null;
  return names.some((k) => k.length >= 4 && !/\d/.test(k) && levenshtein(soundKey(k), sn, 1) <= 1) ? item.a : null;
}

// ---------- a player's day ----------
/** A "Did you mean …?": what was typed and the answer it looks like. */
export interface Suggestion { submitted: string; suggestion: string }
export interface ShownQuestion { id: string; topic: string; q: string; stage: number; msLeft: number }
export interface RunSummary {
  score: number; goal: boolean; time: number; res: GolazoRunRec["res"];
  questions: { q: string; topic: string; a: string | null; typed: string | null; points: number | null; secs: number | null }[];
}
export interface DayState {
  day: string; dayNo: number; open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null; total: number; nextDayIn: number;
  runs: { score: number; goal: boolean; time: number; res: GolazoRunRec["res"] }[];
  /** The run being played (unfinished), if any. */
  current: { run: number; stage: number; hearts: number; res: GolazoRunRec["res"]; points: number[]; secs: number[]; score: number; question: ShownQuestion; pending: Suggestion | null } | null;
}

const runScore = (r: GolazoRunRec) => Math.max(0, r.points.reduce((s, p) => s + p, 0) + (r.goal ? GOAL : 0));
const shown = (r: GolazoRunRec, now: number): ShownQuestion => {
  const q = BY_ID.get(r.qids[r.stage])!;
  return { id: q.id, topic: q.topic, q: q.q, stage: r.stage, msLeft: Math.min(SECONDS * 1000, Math.max(0, SECONDS * 1000 - (now - (r.askedAt ?? now)))) };
};
const summary = (r: GolazoRunRec): RunSummary => ({
  score: r.score, goal: r.goal, time: +r.secs.reduce((s, t) => s + t, 0).toFixed(1), res: r.res,
  questions: r.qids.map((id, i) => {
    const q = BY_ID.get(id)!, reached = i < r.res.length;
    return { q: q.q, topic: q.topic, a: reached ? q.a : null, typed: reached ? r.typed[i] : null, points: reached ? r.points[i] : null, secs: reached ? r.secs[i] : null };
  }),
});
/** Settle an answer (or a timeout) on the current question. Returns what happened. */
function settle(r: GolazoRunRec, text: string, now: number, how: { at?: number; ok?: boolean } = {}) {
  const q = BY_ID.get(r.qids[r.stage])!;
  const at = how.at ?? now; // when it was typed: a "Did you mean …?" stops the clock
  const ms = at - (r.askedAt ?? at);
  const timedOut = ms > SECONDS * 1000 + GRACE_MS || !text.trim();
  const secs = Math.min(SECONDS, Math.max(0, ms / 1000)); // (the clock starts after the dribble, so it can't be negative)
  const ok = !timedOut && (how.ok ?? isRight(q, text));
  const outcome: "beat" | "miss" | "out" = ok ? "beat" : r.hearts > 0 ? "miss" : "out";
  if (outcome === "miss") r.hearts--;
  r.res.push(outcome); r.points.push(ok ? BEAT + speedBonus(secs) : -MISS); r.secs.push(+secs.toFixed(1)); r.typed.push(timedOut ? "" : text.trim().slice(0, 80));
  r.pending = null;
  if (outcome === "out") r.done = true;
  else if (r.stage === PER_RUN - 1) { r.goal = true; r.done = true; }
  else { r.stage++; r.askedAt = now + ANIM_MS; }
  if (r.done) r.askedAt = null;
  r.score = runScore(r);
  return { ok, outcome, answer: q.a, points: r.points[r.points.length - 1], secs: +secs.toFixed(1), timedOut };
}
/**
 * Re-checks every answer already typed to one DAILY GOLAZO question against today's answer check, and turns the
 * misses that now count into beats: 100 + the speed bonus instead of −50, the spare heart back, and the goal when it
 * was the fifth question. A run that ended on that answer stays ended (the rest can't be replayed). Nothing is taken
 * away. Returns how many answers changed.
 */
export async function regradeGolazo(qid: string): Promise<number> {
  const q = BY_ID.get(qid); if (!q) return 0;
  const n = await mutate((db) => {
    let changed = 0;
    for (const day of Object.values(db.golazo ?? {})) for (const rec of Object.values(day)) {
      let touched = false;
      for (const r of rec.runs) r.qids.forEach((id, i) => {
        if (id !== qid || i >= r.res.length || r.res[i] === "beat" || !r.typed[i] || !isRight(q, r.typed[i])) return;
        if (r.res[i] === "miss") r.hearts++;
        else if (i === PER_RUN - 1) r.goal = true;                // the "out" was on the shot: now it's a goal
        r.res[i] = "beat"; r.points[i] = BEAT + speedBonus(r.secs[i] ?? SECONDS);
        r.score = runScore(r); touched = true; changed++;
      });
      if (touched) rec.total = total(rec);
    }
    return changed;
  });
  if (n) BOARD.clear();
  return n;
}
/** A question left open longer than the clock allows (the page was closed) counts as out of time. */
function settleStale(r: GolazoRunRec, now: number) {
  // a "Did you mean …?" left unanswered counts as a no: what was typed stands
  if (!r.done && r.pending && now - r.pending.at > CONFIRM_MS) settle(r, r.pending.raw, now, { at: r.pending.at, ok: false });
  if (r.pending) return; // the clock is stopped while the player decides
  while (!r.done && r.askedAt && now - r.askedAt > SECONDS * 1000 + GRACE_MS) settle(r, "", r.askedAt + SECONDS * 1000 + GRACE_MS + 1);
}
const total = (rec: GolazoRec) => rec.runs.reduce((s, r) => s + r.score, 0);

export async function golazoState(playerId: string): Promise<DayState> {
  await requireGolazo();
  const now = Date.now(), day = dateKey(now), access = await golazoAccess();
  const rec = await mutate((db) => {
    const r = db.golazo[day]?.[playerId];
    if (r) { for (const run of r.runs) settleStale(run, now); r.total = total(r); }
    return r ? structuredClone(r) : null;
  });
  const cur = rec?.runs.find((r) => !r.done) ?? null;
  return {
    day, dayNo: dayNumber(day), ...access, total: rec ? total(rec) : 0,
    nextDayIn: Date.parse(`${addDays(day, 1)}T00:00:00Z`) - now,
    runs: (rec?.runs ?? []).filter((r) => r.done).map((r) => ({ score: r.score, goal: r.goal, time: +r.secs.reduce((s, t) => s + t, 0).toFixed(1), res: r.res })),
    current: cur ? { run: rec!.runs.indexOf(cur), stage: cur.stage, hearts: cur.hearts, res: cur.res, points: cur.points, secs: cur.secs, score: cur.score, question: shown(cur, now),
      pending: cur.pending ? { submitted: cur.pending.raw, suggestion: cur.pending.suggestion } : null } : null,
  };
}

/** Kick off the next run of the day (or carry on with the one already started). */
export async function startRun(playerId: string) {
  await requireGolazo();
  await ensurePlayer(playerId);
  const now = Date.now(), day = dateKey(now), test = !golazoOpen();
  const out = await mutate((db) => {
    const days = (db.golazo[day] ??= {});
    const rec = (days[playerId] ??= { runs: [], total: 0, at: now, ...(test ? { test } : {}) });
    for (const r of rec.runs) settleStale(r, now);
    let run = rec.runs.find((r) => !r.done);
    if (!run) {
      if (rec.runs.length >= RUNS_A_DAY) throw new GameError(400, "That's today's three runs. Come back tomorrow!");
      run = { qids: runQuestions(day, rec.runs.length), stage: 0, hearts: SPARE, askedAt: now, res: [], points: [], secs: [], typed: [], goal: false, score: 0, done: false, startedAt: now };
      rec.runs.push(run);
    }
    rec.total = total(rec); rec.at = now;
    return { run: rec.runs.indexOf(run), stage: run.stage, hearts: run.hearts, res: [...run.res], points: [...run.points], secs: [...run.secs], score: run.score, question: shown(run, now) };
  });
  BOARD.clear();
  return out;
}

/**
 * An answer to the current question (empty text = out of time). Returns what happened, and the next question or the
 * run's card; or, for a close spelling, { suggest } ("Did you mean …?"). `confirm` answers that: true takes the
 * suggested answer, false keeps what was typed (and it's wrong). Once asked, the answer is locked in: sending
 * something else only brings the same question back, so suggestions can't be used to fish for the answer.
 */
export async function answerQuestion(playerId: string, body: { text?: unknown; qid?: unknown; confirm?: unknown }) {
  await requireGolazo();
  const text = typeof body.text === "string" ? body.text.slice(0, 120) : "";
  const now = Date.now(), day = dateKey(now);
  const out = await mutate((db) => {
    const rec = db.golazo[day]?.[playerId] ?? db.golazo[addDays(day, -1)]?.[playerId]; // a run started just before midnight
    const run = rec?.runs.find((r) => !r.done);
    if (!rec || !run) throw new GameError(400, "There's no run going. Kick off a new one!");
    if (body.qid && body.qid !== run.qids[run.stage]) throw new GameError(409, "That question has already been answered.");
    let result: ReturnType<typeof settle>;
    const p = run.pending;
    if (p) {
      const live = now - p.at <= CONFIRM_MS;
      if (typeof body.confirm !== "boolean" && live) return { suggest: { submitted: p.raw, suggestion: p.suggestion } as Suggestion };
      result = settle(run, p.raw, now, { at: p.at, ok: live && body.confirm === true });
    } else {
      const q = BY_ID.get(run.qids[run.stage])!;
      const inTime = now - (run.askedAt ?? now) <= SECONDS * 1000 + GRACE_MS;
      const suggestion = inTime && text.trim() ? nearAnswer(q, text) : null;
      if (suggestion) {
        run.pending = { raw: text.trim().slice(0, 80), at: now, suggestion };
        return { suggest: { submitted: run.pending.raw, suggestion } as Suggestion };
      }
      result = settle(run, text, now);
    }
    rec.total = total(rec); rec.at = now;
    return {
      ...result, stage: run.stage, hearts: run.hearts, score: run.score, done: run.done, goal: run.goal,
      next: run.done ? null : shown(run, now), run: run.done ? summary(run) : null,
      runsLeft: RUNS_A_DAY - rec.runs.filter((r) => r.done).length,
    };
  });
  if ("done" in out && out.done) BOARD.clear();
  return out;
}

// ---------- the tables: Today (the day's total) and All-time (each player's best day) ----------
export interface GolazoRow { rank: number; playerId: string; name: string; avatar: string; score: number; runs: number; goals: number; vip: boolean; isYou: boolean; holds?: AwardKind[]; look?: Look }
const BOARD_TTL = 20_000;
const BOARD = ((globalThis as { __rabonaGolazoBoards?: Map<string, { at: number; rows: Omit<GolazoRow, "rank" | "isYou">[] }> }).__rabonaGolazoBoards ??= new Map());

export async function golazoBoard(playerId: string, period: unknown) {
  await requireGolazo();
  const p = period === "alltime" ? "alltime" : "daily";
  const today = dateKey(), open = golazoOpen();
  const key = `${p}:${today}:${open}`;
  let hit: { at: number; rows: Omit<GolazoRow, "rank" | "isYou">[] } | undefined = BOARD.get(key);
  if (!hit || Date.now() - hit.at > BOARD_TTL) {
    const rows = await read((db) => {
      const badges = holderBadges(db);
      const best = new Map<string, { score: number; runs: number; goals: number }>();
      const days = p === "daily" ? [today] : Object.keys(db.golazo);
      for (const d of days) for (const [pid, rec] of Object.entries(db.golazo[d] ?? {})) {
        if (open && rec.test) continue;                       // admins' test runs from before the opening
        const done = rec.runs.filter((r) => r.done);
        if (!done.length) continue;
        const score = done.reduce((s, r) => s + r.score, 0), goals = done.filter((r) => r.goal).length;
        const cur = best.get(pid);
        if (!cur || score > cur.score) best.set(pid, { score, runs: done.length, goals });
      }
      return [...best.entries()].filter(([pid]) => db.players[pid]).map(([pid, v]) => {
        const pl = db.players[pid];
        return { playerId: pid, name: pl.name, avatar: pl.avatar, ...v, vip: isActive(pl.subscription) || !!pl.lifetime, holds: badges.get(pid) ?? [], look: lookFrom(pl.equipped) };
      }).sort((a, b) => b.score - a.score || b.goals - a.goals);
    });
    hit = { at: Date.now(), rows };
    BOARD.set(key, hit);
  }
  const ranked: GolazoRow[] = hit.rows.map((r, i, all) => ({ ...r, rank: i > 0 && all[i - 1].score === r.score ? -1 : i + 1, isYou: r.playerId === playerId }));
  for (let i = 0; i < ranked.length; i++) if (ranked[i].rank === -1) ranked[i].rank = ranked[i - 1].rank;
  return { period: p, rows: ranked.slice(0, 100), you: ranked.find((r) => r.isYou) ?? null, players: ranked.length, day: today };
}
