import "server-only";
import { readFileSync } from "fs";
import path from "path";
import type { Category } from "@/lib/shared";
import { COMPILED, compile, matchAnswer, suggestAnswer, type CompiledQuestion } from "./matcher";
import { CORRECTIONS, JUNK_ALIASES, RENAMED, WRONG_LINKS } from "./corrections";
import { levenshtein, normalize } from "./normalize";

/**
 * The question banks beyond the hand-written one (scripts/unlimited/build.ts, from Wikidata):
 * - daily-reserve.json: questions kept for the daily challenge, each used once and never shown in Unlimited
 *   before its day;
 * - unlimited-bank.json: questions only ever played in Unlimited.
 * Thousands of questions with tens of thousands of answers would take a lot of memory compiled at once, so a
 * question is compiled the first time it's needed and kept in a bounded cache.
 */
export interface RawQuestion { id: string; category: string; difficulty: 1 | 2 | 3; text: string; answers: string[]; views: Record<string, number> }
export interface QuestionMeta { id: string; category: Category; difficulty: 1 | 2 | 3; answers: number }

const meta = (qs: RawQuestion[]): QuestionMeta[] =>
  qs.map((q) => ({ id: q.id, category: q.category as Category, difficulty: q.difficulty, answers: q.answers.length }));

/** Read from disk (not imported), so megabytes of answers aren't bundled into the server code or type-checked. */
function load(file: string): RawQuestion[] {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "src/server/kb", file), "utf8")) as RawQuestion[];
  } catch (e) {
    console.error(`[rabona] couldn't read ${file}:`, (e as Error).message);
    return [];
  }
}
const RESERVE = load("daily-reserve.json");
const UNLIMITED = load("unlimited-bank.json");
const reserveById = new Map(RESERVE.map((q) => [q.id, q]));
const unlimitedById = new Map(UNLIMITED.map((q) => [q.id, q]));
export const RESERVE_META = meta(RESERVE);
export const UNLIMITED_META = meta(UNLIMITED);

/** Accepted answers an admin added (db.extraAnswers), merged into reserve and Unlimited questions when compiled. */
let EXTRAS = new Map<string, string[]>();
/** Answers an admin removed as wrong (db.removedAnswers), dropped from reserve and Unlimited questions when compiled. */
let REMOVED = new Map<string, string[]>();
/** How familiar added answers are (db.extraViews, yearly Wikipedia views, see kb/added-views.ts), for their tiers. */
let VIEWS = new Map<string, Record<string, number>>();
export function setBankExtras(extras: Record<string, string[]>, removed: Record<string, string[]> = {}, views: Record<string, Record<string, number>> = {}) {
  const mine = <T,>(o: Record<string, T>) => new Map(Object.entries(o).filter(([id]) => reserveById.has(id) || unlimitedById.has(id)));
  const next = mine(extras), nextRemoved = mine(removed), nextViews = mine(views);
  for (const id of new Set([...EXTRAS.keys(), ...next.keys(), ...REMOVED.keys(), ...nextRemoved.keys(), ...VIEWS.keys(), ...nextViews.keys()])) {
    const was = (EXTRAS.get(id) ?? []).join("\n") + "\n--\n" + (REMOVED.get(id) ?? []).join("\n") + "\n--\n" + JSON.stringify(VIEWS.get(id) ?? {});
    const now = (next.get(id) ?? []).join("\n") + "\n--\n" + (nextRemoved.get(id) ?? []).join("\n") + "\n--\n" + JSON.stringify(nextViews.get(id) ?? {});
    if (was !== now) cache.delete(id); // recompile with them
  }
  EXTRAS = next;
  REMOVED = nextRemoved;
  VIEWS = nextViews;
}

const JUNK = new Set(JUNK_ALIASES.map(normalize));

/** Undo Wikidata vandalism: restore vandalized shown names (moving their readership along) and drop junk aliases. */
export function cleanAnswers(answers: string[], views: Record<string, number>): { answers: string[]; views: Record<string, number> } {
  let outViews = views;
  const out = answers.map((a) => {
    const [name, ...aliases] = a.split("|");
    const real = RENAMED[name];
    const was = normalize(name);
    if (real && outViews && was in outViews) { outViews = { ...outViews, [normalize(real)]: outViews[was] }; delete outViews[was]; }
    const kept = aliases.filter((x) => !JUNK.has(normalize(x)));
    return real || kept.length !== aliases.length ? [real ?? name, ...kept].join("|") : a;
  });
  return { answers: out, views: outViews };
}

/** Players whose link to a club named in the question is wrong (WRONG_LINKS). */
function wrongLinks(text: string): string[] {
  return Object.entries(WRONG_LINKS).filter(([, clubs]) => clubs.some((c) => new RegExp(`(for|both|and) ${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( and|\\.)`).test(text))).map(([name]) => name);
}

/** Drop answers whose canonical name (the part before the first "|") is in `names`, ignoring accents and case. */
export function withoutRemoved(answers: string[], names: string[] | undefined): string[] {
  if (!names?.length) return answers;
  const drop = new Set(names.map(normalize));
  return answers.filter((a) => !drop.has(normalize(a.split("|")[0])));
}

const CACHE_MAX = 400;
const cache = new Map<string, CompiledQuestion>();

/** Any question by id: hand-written or approved harvested (always compiled), daily reserve, or Unlimited-only. */
export function getQuestion(id: string): CompiledQuestion | undefined {
  const known = COMPILED.get(id);
  if (known) return known;
  const hit = cache.get(id);
  if (hit) {
    cache.delete(id); // most recently used last
    cache.set(id, hit);
    return hit;
  }
  const raw = reserveById.get(id) ?? unlimitedById.get(id);
  if (!raw) return undefined;
  const fix = CORRECTIONS[id];
  const { answers, views } = cleanAnswers(raw.answers, raw.views);
  const base = withoutRemoved(answers, [...(fix?.remove ?? []), ...wrongLinks(raw.text), ...(REMOVED.get(id) ?? [])]);
  const q = compile({ id: raw.id, category: raw.category as Category, difficulty: raw.difficulty, text: raw.text, answers: mergeExtras(id, base, [...(fix?.add ?? []), ...(EXTRAS.get(id) ?? [])]), views: { ...views, ...VIEWS.get(id) } });
  cache.set(id, q);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return q;
}

/**
 * A question's answers plus added ones (admin's and corrections.ts), each added name going where it belongs: a name
 * that is already one of the question's answers by another name ("Pep" for Pep Guardiola, "UAE" or "الامارات" for
 * the United Arab Emirates, "Corea del Norte", a misspelling such as "Wegner") becomes another spelling of that answer,
 * so it shares its tier and counts as the same answer; only really new names become new answers (withExtras).
 */
export function mergeExtras(id: string, base: string[], extras: string[] | undefined): string[] {
  if (!extras?.length) return base;
  let out = [...base];
  for (const line of extras) {
    // compared with the answers so far, the earlier added ones included ("Artur" after "Arthur Melo")
    const probe = compile({ id: `${id}#probe`, category: "players" as Category, difficulty: 2, text: "", answers: out });
    const names = line.split("|").map((x) => x.trim()).filter(Boolean);
    let hit: number | null = null;
    for (const n of names) {
      const m = matchAnswer(probe, n, { typos: false });
      if (m && m.how !== "tokens") { hit = m.answerIndex; break; }
    }
    const one = names.length === 1 ? normalize(names[0]) : "";
    if (hit === null && one && !one.includes(" ") && one.length >= 3) {
      // a first name or the start of a surname that fits one answer only ("Pep", "Hansi", "Lewa" for Lewandowski)
      const fits = probe.answers.map((a, i) => (a.key.split(" ").some((w) => w === one || (one.length >= 4 && w.startsWith(one))) ? i : -1)).filter((i) => i >= 0);
      if (fits.length === 1) hit = fits[0];
    }
    if (hit === null && one.length >= 5) {   // an accepted misspelling of an answer ("naglesman", "Wegner")
      const s = suggestAnswer(probe, names[0]);
      if (s && [...probe.lookup].some(([k, hs]) => hs.some((h) => h.answer === s.answerIndex) && levenshtein(one, k, 3) <= (one.length >= 8 ? 3 : 2))) hit = s.answerIndex;
    }
    if (hit === null) { out = withExtras(out, [line]); continue; }
    const have = new Set(out[hit].split("|").map((x) => normalize(x)));
    const more = names.filter((x) => normalize(x) && !have.has(normalize(x)));
    if (more.length) out[hit] = [out[hit], ...more].join("|");
  }
  return out;
}

/**
 * A question's answers plus admin-added ones. An added line for an answer that's already there ("Andriy Shevchenko|
 * Shevchencko", from accepting a common misspelling) adds its extra spellings to that answer instead of a duplicate.
 */
export function withExtras(answers: string[], extras: string[] | undefined): string[] {
  if (!extras?.length) return answers;
  const key = (a: string) => a.split("|")[0].trim().toLowerCase();
  const out = [...answers];
  const at = new Map(out.map((a, i) => [key(a), i]));
  for (const e of extras) {
    const i = at.get(key(e));
    if (i === undefined) { at.set(key(e), out.length); out.push(e); continue; }
    const have = new Set(out[i].split("|").map((x) => x.trim().toLowerCase()));
    const more = e.split("|").slice(1).map((x) => x.trim()).filter((x) => x && !have.has(x.toLowerCase()));
    if (more.length) out[i] = [out[i], ...more].join("|");
  }
  return out;
}

export const isReserve = (id: string) => reserveById.has(id);
export const isUnlimitedOnly = (id: string) => unlimitedById.has(id);

/**
 * The kind of question, for variety in a day's seven: "both" (played for two clubs), "intl" (a country's
 * internationals at a club), "gk", "coach", "award", … Hand-written questions count by their category.
 */
export function familyOf(id: string, category: string): string {
  const m = id.match(/^(?:ul|wd)-(both|intl|gk|coach|managers|award|champions|nations)-/);
  if (!m) return `hand:${category}`;
  return m[1] === "managers" ? "coach" : m[1];
}
