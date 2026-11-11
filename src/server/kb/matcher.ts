import "server-only";
import { GLOBAL_ALIASES } from "./aliases";
import { allowedDistance, levenshtein, normalize, soundKey, typoCost } from "./normalize";
import { arabicSkeleton, hasArabic, latinSkeletons, looseSkeleton } from "./arabic";
import { arabicKey, arabicKeyBare, otherNames } from "./names-i18n";
import { QUESTION_BANK } from "./questions";
import { computeTiers, type TierSource } from "./tiers";
import type { RarityId } from "@/lib/shared";
import type { QuestionDef } from "./types";

/** Priority of a lookup key: canonical names beat explicit aliases, which beat generated surnames. */
const enum Prio { Canonical = 0, Alias = 1, Surname = 2 }

interface KeyHit { answer: number; prio: Prio }

export interface CompiledAnswer {
  key: string; // stable id for counting (normalized canonical)
  display: string;
  tier: RarityId; // fixed rarity tier (tiers.ts); admin corrections are applied on top at scoring time
  views: number | null; // yearly English Wikipedia views behind the tier, when measured
  tierSource: TierSource;
}

export interface CompiledQuestion extends Omit<QuestionDef, "answers"> {
  answers: CompiledAnswer[];
  lookup: Map<string, KeyHit[]>;
  fuzzyKeys: string[];
  tokenSets: { answer: number; tokens: string[] }[];
}

const NAME_PARTICLES = new Set(["van", "de", "di", "da", "dos", "der", "del", "le", "la", "von", "den", "mac", "ten"]);
// Generic words that must never become stand-alone answers via surname generation.
const SURNAME_STOP = new Set([
  "united", "city", "real", "stadium", "arena", "park", "stadion", "estadio", "stade", "olympic", "national",
  "international", "athletic", "sporting", "county", "rovers", "wanderers", "town", "albion", "juniors", "club",
  "junior", "silva", "santos", "lions", "eagles", "stars", "boys", "green", "blue", "bleus", "madrid", "milan",
  "munich", "london", "germany", "korea", "arabia", "coast", "africa", "union", "republic", "bowl", "lane", "road",
  "ground", "dock", "cup", "plate",
]);

/** Lookup keys that are a translated name (names-i18n.ts), by compiled answer list: skipped by the Arabic skeletons. */
const TRANSLATED = new WeakMap<object, Set<string>>();
const GLOBAL_BY_KEY = new Map<string, string[]>();
for (const [name, aliases] of Object.entries(GLOBAL_ALIASES)) GLOBAL_BY_KEY.set(normalize(name), aliases);

function surnameKeys(canonicalKey: string): string[] {
  const tokens = canonicalKey.split(" ");
  if (tokens.length < 2) return [];
  const out: string[] = [];
  const last = tokens[tokens.length - 1];
  if (last.length >= 4 && !SURNAME_STOP.has(last) && !/^\d+$/.test(last)) out.push(last);
  // "Robin van Persie" -> "van persie"; "Alfredo Di Stefano" -> "di stefano"
  for (let i = 1; i < tokens.length - 1; i++) {
    if (NAME_PARTICLES.has(tokens[i])) out.push(tokens.slice(i).join(" "));
  }
  return out;
}

export function compile(def: QuestionDef): CompiledQuestion {
  const lookup = new Map<string, KeyHit[]>();
  const add = (k: string, hit: KeyHit) => {
    if (!k) return;
    const list = lookup.get(k) ?? [];
    if (!list.some((h) => h.answer === hit.answer)) list.push(hit);
    else {
      const existing = list.find((h) => h.answer === hit.answer)!;
      existing.prio = Math.min(existing.prio, hit.prio);
    }
    lookup.set(k, list);
  };

  const answers: CompiledAnswer[] = [];
  const surnameCandidates = new Map<string, Set<number>>();
  const tokenSets: { answer: number; tokens: string[] }[] = [];

  def.answers.forEach((raw, i) => {
    const [display, ...inline] = raw.split("|").map((s) => s.trim());
    const key = normalize(display);
    // Zipf-like popularity by list position.
    answers.push({ key, display, tier: "common", views: null, tierSource: "list" });
    add(key, { answer: i, prio: Prio.Canonical });
    const aliases = [...inline, ...(GLOBAL_BY_KEY.get(key) ?? [])];
    for (const a of aliases) add(normalize(a), { answer: i, prio: Prio.Alias });
    for (const s of [key, ...aliases.map(normalize)].flatMap(surnameKeys)) {
      const set = surnameCandidates.get(s) ?? new Set<number>();
      set.add(i);
      surnameCandidates.set(s, set);
    }
    if (key.includes(" ")) tokenSets.push({ answer: i, tokens: key.split(" ") });
  });

  // Surnames only count when they identify exactly one answer in this question.
  for (const [s, set] of surnameCandidates) {
    if (set.size === 1) add(s, { answer: [...set][0], prio: Prio.Surname });
  }
  // The answer's names in the players' other languages ("Alemania", "Bayern Múnich"): aliases, without surnames.
  const translated = new Set<string>();
  answers.forEach((a, i) => {
    for (const n of otherNames(a.display).latin) {
      const k = normalize(n);
      if (!k || lookup.get(k)?.some((h) => h.answer === i)) continue;
      add(k, { answer: i, prio: Prio.Alias });
      translated.add(k);
    }
  });

  TRANSLATED.set(answers, translated);
  computeTiers(def.id, answers, def.views).forEach((t, i) => {
    answers[i].tier = t.tier;
    answers[i].views = t.views;
    answers[i].tierSource = t.source;
  });

  const fuzzyKeys = [...lookup.keys()].filter((k) => k.length >= 4);
  return { ...def, answers, lookup, fuzzyKeys, tokenSets };
}

export const COMPILED: Map<string, CompiledQuestion> = new Map(QUESTION_BANK.map((d) => [d.id, compile(d)]));

/** Every name and alias accepted by any question (hand-written or approved harvest), rebuilt when the bank grows. */
let known: { size: number; keys: Set<string> } | null = null;
function knownName(n: string): boolean {
  if (!known || known.size !== COMPILED.size) {
    const keys = new Set<string>();
    for (const q of COMPILED.values()) for (const k of q.lookup.keys()) keys.add(k);
    known = { size: COMPILED.size, keys };
  }
  return known.keys.has(n);
}

/**
 * Nicknames shared by two people in the curated alias list (aliases.ts): "Ronaldo" is the Brazilian Ronaldo's own
 * name and Cristiano Ronaldo's nickname. Only this list counts, so place and club names that happen to repeat across
 * questions never trigger a question to the player.
 */
const SHARED_NAMES = (() => {
  const owners = new Map<string, Set<string>>();
  for (const [k, aliases] of GLOBAL_BY_KEY) for (const name of [k, ...aliases.map(normalize)]) {
    const set = owners.get(name) ?? new Set<string>();
    set.add(k);
    owners.set(name, set);
  }
  return new Set([...owners].filter(([, set]) => set.size >= 2).map(([name]) => name));
})();
function personOf(canonicalKey: string): string {
  if (GLOBAL_BY_KEY.has(canonicalKey)) return canonicalKey;
  for (const [k, aliases] of GLOBAL_BY_KEY) if (aliases.some((a) => normalize(a) === canonicalKey)) return k;
  return canonicalKey;
}

/** "Ronaldo (R9)": the display name plus a short nickname (with a digit, like CR7 or R9) when it has one. */
export function labelFor(q: CompiledQuestion, answer: number): string {
  const a = q.answers[answer];
  const short = (GLOBAL_BY_KEY.get(personOf(a.key)) ?? []).find((x) => x.length <= 4 && /\d/.test(x));
  return short && !a.display.includes(short) ? `${a.display} (${short})` : a.display;
}

export type Resolution =
  | { kind: "match"; match: MatchResult }
  | { kind: "choose"; options: MatchResult[] } // the name fits several answers here, or might mean someone else
  | null;

/**
 * For the games: a typed name is either a clear answer, or one that must be confirmed because it could mean more than
 * one person. Several answers here sharing the name ("Ronaldo" when both Ronaldos count) → choose between them; one
 * answer here, but the name also belongs to someone else in the bank ("Ronaldo" when only R9 counts) → confirm that
 * one (only for nicknames shared in the curated alias list). Everything else goes through matchAnswer (and suggestAnswer for close spellings).
 */
export function resolveAnswer(q: CompiledQuestion, input: string): Resolution {
  if (hasArabic(input)) {
    const hits = arabicHits(q, input);
    const toRes = (i: number): MatchResult => ({ answerIndex: i, key: q.answers[i].key, display: q.answers[i].display, how: "alias" });
    if (hits.length === 1) return { kind: "match", match: toRes(hits[0]) };
    if (hits.length >= 2) return { kind: "choose", options: hits.slice(0, 4).map(toRes) };
    return null;
  }
  const n = normalize(input);
  const hits = n ? q.lookup.get(n) : undefined;
  if (hits?.length) {
    const answers = [...new Set(hits.map((h) => h.answer))];
    const toRes = (i: number): MatchResult => ({ answerIndex: i, key: q.answers[i].key, display: q.answers[i].display, how: "exact" });
    if (answers.length >= 2) return { kind: "choose", options: answers.map(toRes) };
    if (SHARED_NAMES.has(n)) return { kind: "choose", options: [toRes(answers[0])] };
  }
  const m = matchAnswer(q, input, { typos: false });
  return m ? { kind: "match", match: m } : null;
}

/** Whether the input is one of the question's translated names (names-i18n.ts), as opposed to an English one. */
export function isTranslatedName(q: CompiledQuestion, input: string): boolean {
  return TRANSLATED.get(q.answers)?.has(normalize(input)) ?? false;
}

export interface MatchResult {
  answerIndex: number;
  key: string;
  display: string;
  how: "exact" | "alias" | "surname" | "fuzzy" | "tokens";
}

function pick(hits: KeyHit[]): KeyHit {
  return [...hits].sort((a, b) => a.prio - b.prio || a.answer - b.answer)[0];
}

/**
 * Validate a free-text answer against one question's accepted answers. Returns null when invalid.
 * `typos: false` (the games) only accepts exact names, aliases, surnames and full names inside a longer input;
 * close spellings go through suggestAnswer instead, so the player confirms them ("Did you mean …?").
 */
export function matchAnswer(q: CompiledQuestion, input: string, opts: { typos?: boolean } = {}): MatchResult | null {
  const typos = opts.typos ?? true;
  if (hasArabic(input)) {
    const hits = arabicHits(q, input);
    return hits.length === 1 ? { answerIndex: hits[0], key: q.answers[hits[0]].key, display: q.answers[hits[0]].display, how: "alias" } : null;
  }
  const n = normalize(input);
  if (!n || n.length > 80) return null;
  const toResult = (answer: number, how: MatchResult["how"]): MatchResult => ({
    answerIndex: answer,
    key: q.answers[answer].key,
    display: q.answers[answer].display,
    how,
  });

  const exact = q.lookup.get(n);
  if (exact?.length) {
    const hit = pick(exact);
    return toResult(hit.answer, hit.prio === Prio.Canonical ? "exact" : hit.prio === Prio.Alias ? "alias" : "surname");
  }

  // Typo tolerance: unique closest key within the allowed edit distance. Never for an input that is itself an
  // accepted name somewhere in the bank: "Iraq" is a real country, not a typo for Iran.
  const max = allowedDistance(n.length);
  if (typos && max > 0 && !knownName(n)) {
    let best = max + 1;
    let answersAtBest = new Set<number>();
    for (const k of q.fuzzyKeys) {
      const d = levenshtein(n, k, Math.min(max, allowedDistance(k.length)));
      if (d > max || d > allowedDistance(k.length)) continue;
      if (d < best) {
        best = d;
        answersAtBest = new Set(q.lookup.get(k)!.map((h) => h.answer));
      } else if (d === best) {
        for (const h of q.lookup.get(k)!) answersAtBest.add(h.answer);
      }
    }
    if (best <= max && answersAtBest.size === 1) return toResult([...answersAtBest][0], "fuzzy");
  }

  // A name plus a nickname that settles it ("Ronaldo CR7", "R9 Ronaldo"): every word that is a name must fit the
  // same single answer. A word naming someone who isn't an answer here ("Ronaldo CR7" when only R9 is) blocks it.
  const words = n.split(" ");
  if (words.length >= 2 && words.length <= 4) {
    let common: number[] | null = null;
    let blocked = false;
    for (const w of words) {
      const hits = q.lookup.get(w);
      if (hits?.length) {
        const here: number[] = hits.map((h) => h.answer);
        common = common === null ? [...new Set(here)] : (common as number[]).filter((x) => here.includes(x));
      } else if (w.length >= 2 && knownName(w)) blocked = true;
    }
    if (!blocked && common !== null && (common as number[]).length === 1) return toResult((common as number[])[0], "tokens");
  }

  // Full name embedded in a longer input ("Sir Alex Ferguson OBE"): all canonical tokens present.
  const inputTokens = new Set(n.split(" "));
  const tokenHits = q.tokenSets.filter((t) => t.tokens.every((tok) => inputTokens.has(tok)));
  const uniq = new Set(tokenHits.map((t) => t.answer));
  if (uniq.size === 1) return toResult([...uniq][0], "tokens");

  return null;
}

/** Sanity checks used by the test script: every canonical and alias must resolve to its own answer. */
export function selfCheck(): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const q of COMPILED.values()) {
    if (ids.has(q.id)) problems.push(`duplicate question id ${q.id}`);
    ids.add(q.id);
    const keys = new Set<string>();
    q.answers.forEach((a, i) => {
      if (keys.has(a.key)) problems.push(`${q.id}: duplicate answer ${a.display}`);
      keys.add(a.key);
      const m = matchAnswer(q, a.display);
      if (!m || m.answerIndex !== i) problems.push(`${q.id}: canonical "${a.display}" resolves to ${m?.display ?? "nothing"}`);
    });
    if (q.answers.length < 4) problems.push(`${q.id}: only ${q.answers.length} answers`);
  }
  return problems;
}

const SUGGEST_STOP = new Set([...SURNAME_STOP, ...NAME_PARTICLES, "fc", "cf", "sc", "ac", "afc", "the", "and", "of", "jr", "sr"]);

/**
 * The accepted answer the player most likely meant, for a "Did you mean …?" prompt when matchAnswer (without
 * typo tolerance) finds nothing. First a close spelling of a whole name or alias ("Lewandoski", "ajac"); failing
 * that, the answer sharing the most words with the input, near spellings included ("Arturo Vidall", "Coutinho
 * Philippe"). Ties go to the more famous answer (earlier in the list). Null when nothing is close.
 */
export function suggestAnswer(q: CompiledQuestion, input: string): MatchResult | null {
  if (hasArabic(input)) {
    const a = arabicNear(q, input);
    return a === null ? null : { answerIndex: a, key: q.answers[a].key, display: q.answers[a].display, how: "fuzzy" };
  }
  const n = normalize(input);
  if (!n || n.length < 3 || n.length > 80) return null;
  const toResult = (answer: number): MatchResult => ({ answerIndex: answer, key: q.answers[answer].key, display: q.answers[answer].display, how: "fuzzy" });

  // Close spellings of a whole name or alias, up to about a third of the letters wrong (vowel slips, neighbouring
  // keys and doubled letters count half, a swapped pair counts once: see typoCost).
  let close: { answer: number; d: number; score: number } | null = null;
  for (const [k, hits] of q.lookup) {
    if (k.length < 3) continue;
    const limit = Math.max(1, Math.floor(Math.max(k.length, n.length) / 3));
    const d = typoCost(n, k, limit);
    if (d > limit) continue;
    const score = d / Math.max(k.length, n.length);
    for (const h of hits) if (!close || score < close.score || (score === close.score && h.answer < close.answer)) close = { answer: h.answer, d, score };
  }
  // Shared words, exact or (for longer words) one letter off.
  const words = n.split(" ").filter((w) => w.length >= 3 && !SUGGEST_STOP.has(w));
  const sharing = (near: boolean) => {
    let top: { answer: number; shared: number } | null = null;
    for (const [k, hits] of q.lookup) {
      const toks = k.split(" ").filter((t) => t.length >= 3 && !SUGGEST_STOP.has(t));
      let shared = 0;
      for (const w of words) if (toks.some((t) => t === w || (near && w.length >= 5 && levenshtein(w, t, 1) <= 1))) shared++;
      if (!shared) continue;
      for (const h of hits) if (!top || shared > top.shared || (shared === top.shared && h.answer < top.answer)) top = { answer: h.answer, shared };
    }
    return top;
  };

  // A one-letter slip first ("ajac", "Liverpol"), then a word of the name typed exactly ("Fernando", "Manchester"),
  // then a looser spelling ("Inesta"), then near words ("Xavi Hernandes").
  if (close && close.d <= 1) return toResult(close.answer);
  const exactWords = words.length ? sharing(false) : null;
  if (exactWords) return toResult(exactWords.answer);
  if (close) return toResult(close.answer);
  const heard = soundsLike(q, n);
  if (heard !== null) return toResult(heard);
  const nearWords = words.length ? sharing(true) : null;
  return nearWords ? toResult(nearWords.answer) : null;
}

/** Sound codes of every name and alias of a question, worked out once per compiled question. */
const SOUNDS = new WeakMap<CompiledQuestion, { sound: string; words: string[]; answer: number }[]>();
function soundsOf(q: CompiledQuestion) {
  let list = SOUNDS.get(q);
  if (!list) {
    list = [];
    for (const [k, hits] of q.lookup) {
      if (k.length < 4) continue;
      const sound = soundKey(k);
      for (const h of hits) list.push({ sound, words: sound.split(" "), answer: h.answer });
    }
    SOUNDS.set(q, list);
  }
  return list;
}

/**
 * The answer a name written the way it sounds most likely means ("Shezny" → Szczęsny, "Mkitarian" → Mkhitaryan):
 * the whole name sounds the same, or one sound off for longer names; failing that, one typed word sounds like a
 * word of the name ("Bastian Shwainstiger"). Ties go to the more famous answer. Null when nothing sounds close.
 */
function soundsLike(q: CompiledQuestion, n: string): number | null {
  const sn = soundKey(n);
  if (sn.replace(/ /g, "").length < 4) return null;
  const within = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && levenshtein(a, b, 1) <= 1);
  let best: { answer: number; score: number } | null = null;
  const consider = (answer: number, score: number) => { if (!best || score < best.score || (score === best.score && answer < best.answer)) best = { answer, score }; };
  const typed = sn.split(" ").filter((w) => w.length >= 4);
  for (const e of soundsOf(q)) {
    if (e.sound === sn) consider(e.answer, 0);
    else if (within(e.sound, sn)) consider(e.answer, 1);
    else if (typed.some((w) => e.words.some((x) => x.length >= 4 && within(w, x)))) consider(e.answer, 2);
  }
  return best ? (best as { answer: number }).answer : null;
}


// ---------------- Answers typed in Arabic script (see arabic.ts) ----------------

/**
 * Per compiled question: the Arabic names of its answers, letter for letter (names-i18n.ts), the consonant skeletons
 * of every accepted name, alias and surname, and of every name part (first names, "ben arfa"), and looser skeletons
 * for "Did you mean …?". Answers listed by fame, so lists start with the most famous.
 */
interface ArabicIndex { exact: Map<string, number[]>; full: Map<string, number[]>; parts: Map<string, number[]>; loose: Map<string, number[]> }
const ARABIC_INDEX = new WeakMap<CompiledQuestion, ArabicIndex>();
function arabicIndex(q: CompiledQuestion): ArabicIndex {
  let idx = ARABIC_INDEX.get(q);
  if (!idx) {
    const put = (m: Map<string, number[]>, k: string, answer: number) => {
      if (!k) return;
      const list = m.get(k) ?? [];
      if (!list.includes(answer)) list.push(answer);
      m.set(k, list);
    };
    const exact = new Map<string, number[]>(), full = new Map<string, number[]>(), parts = new Map<string, number[]>(), loose = new Map<string, number[]>();
    const skip = TRANSLATED.get(q.answers) ?? new Set<string>();
    for (const [k, hits] of q.lookup) {
      if (k.replace(/ /g, "").length < 4 || skip.has(k)) continue; // codes and initials (ARG, PSG) aren't written in Arabic
      for (const sk of latinSkeletons(k)) for (const h of hits) { put(full, sk, h.answer); put(loose, looseSkeleton(sk), h.answer); }
    }
    q.answers.forEach((a, i) => {
      for (const n of otherNames(a.display).arabic) {
        put(exact, arabicKey(n), i); put(exact, arabicKeyBare(n), i);
        put(full, arabicSkeleton(n), i); put(loose, looseSkeleton(arabicSkeleton(n)), i);
      }
      // name parts: the surname, and the last two words together ("ben arfa", "di maria"). First names alone don't
      // count, as in Latin script ("محمد" is no answer).
      const words = a.key.split(" ");
      const bits = words.length >= 2 ? [words[words.length - 1], words.slice(-2).join(" ")].filter((b) => b.replace(/ /g, "").length >= 4) : [];
      for (const b of bits) for (const sk of latinSkeletons(b)) if (sk.length >= 2) put(parts, sk, i);
    });
    for (const m of [exact, full, parts, loose]) for (const list of m.values()) list.sort((a, b) => a - b); // the more famous first
    idx = { exact, full, parts, loose };
    ARABIC_INDEX.set(q, idx);
  }
  return idx;
}

/**
 * The answers an Arabic-script input names: a known Arabic name letter for letter first, then the consonants of the
 * whole input (with and without the article al-), then, for a longer input, its surname alone ("إيكر كاسياس" →
 * "كاسياس"), then a single name part that fits one answer only ("تشافي" for Xavi Hernández).
 */
function arabicHits(q: CompiledQuestion, input: string): number[] {
  const idx = arabicIndex(q);
  const exactOf = (s: string) => idx.exact.get(arabicKey(s)) ?? idx.exact.get(arabicKeyBare(s));
  const fullOf = (s: string) => {
    for (const keep of [false, true]) {
      const sk = arabicSkeleton(s, keep);
      // one consonant is enough for a short name written out in full ("كاكا" → Kaká)
      if (sk.length >= 2 || (sk.length === 1 && s.trim().length >= 3)) { const hit = idx.full.get(sk); if (hit) return hit; }
    }
    return undefined;
  };
  const partOf = (s: string) => {
    const sk = arabicSkeleton(s);
    const hit = sk.length >= 2 ? idx.parts.get(sk) : undefined;
    return hit?.length === 1 ? hit : undefined;
  };
  const words = arabicKey(input).split(" ").filter(Boolean);
  const tails = words.length >= 2 ? [words.slice(-2).join(" "), words[words.length - 1]].filter((t, i, a) => a.indexOf(t) === i && t !== words.join(" ")) : [];
  for (const s of [input, ...tails]) { const h = exactOf(s); if (h) return h; }
  { const h = fullOf(input); if (h) return h; }
  for (const s of tails) { const h = exactOf(s) ?? fullOf(s); if (h?.length === 1) return h; }
  for (const s of [input, ...tails]) { const h = partOf(s); if (h) return h; }
  return [];
}

/** For "Did you mean …?": the most famous answer a near or looser spelling of an Arabic-script input points to. */
function arabicNear(q: CompiledQuestion, input: string): number | null {
  const idx = arabicIndex(q);
  const sk = arabicSkeleton(input);
  const loose = idx.loose.get(looseSkeleton(sk));
  if (loose?.length === 1 && looseSkeleton(sk).length >= 3) return loose[0];
  if (sk.length < 4) return null;
  let best: number | null = null;
  for (const [k, answers] of idx.full) {
    if (k.length < 4 || levenshtein(sk, k, 1) > 1) continue;
    if (best === null || answers[0] < best) best = answers[0];
  }
  return best;
}
