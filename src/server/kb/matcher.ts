import "server-only";
import { GLOBAL_ALIASES } from "./aliases";
import { allowedDistance, levenshtein, normalize } from "./normalize";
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
  const n = normalize(input);
  if (!n || n.length < 3 || n.length > 80) return null;
  const toResult = (answer: number): MatchResult => ({ answerIndex: answer, key: q.answers[answer].key, display: q.answers[answer].display, how: "fuzzy" });

  // Close spellings of a whole name or alias, up to about a third of the letters wrong.
  let close: { answer: number; d: number; score: number } | null = null;
  for (const [k, hits] of q.lookup) {
    if (k.length < 3) continue;
    const limit = Math.max(1, Math.floor(Math.max(k.length, n.length) / 3));
    const d = levenshtein(n, k, limit);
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
  const nearWords = words.length ? sharing(true) : null;
  return nearWords ? toResult(nearWords.answer) : null;
}
