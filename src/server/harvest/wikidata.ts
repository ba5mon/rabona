import "server-only";
import type { Category } from "@/lib/shared";
import { normalize } from "../kb/normalize";

/**
 * Question templates over Wikidata (CC0). Each template + parameters gives one "Name a…" question with
 * its full answer list, most famous first (by number of Wikipedia language editions), plus aliases
 * (alternative names and other-language spellings) for answer matching.
 *
 * All Wikidata ids below were verified against Wikidata by label and description.
 */
const CLUBS: Record<string, string> = {
  Q7156: "Barcelona", Q8682: "Real Madrid", Q9616: "Chelsea", Q1130849: "Liverpool", Q18656: "Manchester United",
  Q15789: "Bayern Munich", Q1422: "Juventus", Q631: "Inter Milan", Q9617: "Arsenal", Q18741: "Tottenham Hotspur",
  Q50602: "Manchester City", Q1543: "AC Milan", Q8701: "Atlético Madrid", Q483020: "Paris Saint-Germain",
  Q41420: "Borussia Dortmund", Q81888: "Ajax", Q131499: "Benfica", Q128446: "Porto", Q2641: "Napoli", Q2739: "Roma",
  Q5794: "Everton", Q18716: "Newcastle United", Q132885: "Marseille", Q10333: "Valencia", Q10329: "Sevilla", Q704: "Lyon",
};
const CLUB_COMPETITIONS: Record<string, string> = {
  Q9448: "Premier League", Q324867: "La Liga", Q82595: "Bundesliga", Q15804: "Serie A", Q13394: "Ligue 1",
  Q18756: "UEFA Champions League", Q18760: "UEFA Europa League",
};
const NATIONAL_COMPETITIONS: Record<string, string> = {
  Q19317: "FIFA World Cup", Q260858: "UEFA European Championship", Q178750: "Copa América",
};
const AWARDS: Record<string, string> = {
  Q166177: "Ballon d'Or", Q28156245: "The Best FIFA Men's Player award", Q182529: "FIFA World Player of the Year award",
  Q233454: "European Golden Shoe", Q794775: "Premier League Golden Boot",
};
/** "the Premier League" but "La Liga", "Serie A", "Ligue 1". */
const the = (name: string) => (/^(La Liga|Serie A|Ligue 1)$/.test(name) ? name : `the ${name}`);
const PAIR_CLUBS = Object.keys(CLUBS).slice(0, 16); // both-clubs pairs among the biggest 16 (120 pairs)

export interface Candidate {
  id: string;
  template: string;
  params: string[];
  category: Category;
  text: string;
  min: number; // fewer answers than this: no rarity spread, skip
  max: number; // more than this: too broad to judge, skip
  query: string;
  sortByCount?: boolean; // order by a ?n count (e.g. titles) before fame
}

const LABELS = `
  OPTIONAL { ?x skos:altLabel ?alt FILTER(lang(?alt) = "en") }
  OPTIONAL { ?x rdfs:label ?ol FILTER(lang(?ol) IN ("es", "pt", "fr", "it", "de", "nl")) }
  OPTIONAL { ?article schema:about ?x ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }`;
const SELECT = `SELECT ?x ?xLabel ?sl (SAMPLE(?article) AS ?enwiki) (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) (GROUP_CONCAT(DISTINCT ?ol; separator="|") AS ?other)`;

/** Every question the templates can make, in a stable order that interleaves templates. */
export function allCandidates(): Candidate[] {
  const both: Candidate[] = [];
  for (let i = 0; i < PAIR_CLUBS.length; i++) for (let j = i + 1; j < PAIR_CLUBS.length; j++) {
    const [a, b] = [PAIR_CLUBS[i], PAIR_CLUBS[j]];
    both.push({
      id: `wd-both-${a}-${b}`, template: "both-clubs", params: [a, b], category: "players", min: 6, max: 150,
      text: `Name a player who has played for both ${CLUBS[a]} and ${CLUBS[b]}.`,
      query: `${SELECT} WHERE { ?x p:P54/ps:P54 wd:${a}, wd:${b} ; wdt:P106 wd:Q937857 ; wikibase:sitelinks ?sl . ${LABELS} } GROUP BY ?x ?xLabel ?sl`,
    });
  }
  const awards = Object.entries(AWARDS).map(([q, name]): Candidate => ({
    id: `wd-award-${q}`, template: "award", params: [q], category: "awards", min: 6, max: 200,
    text: `Name a winner of the ${name}.`,
    query: `${SELECT} WHERE { ?x p:P166/ps:P166 wd:${q} ; wikibase:sitelinks ?sl . ${LABELS} } GROUP BY ?x ?xLabel ?sl`,
  }));
  const champions = Object.entries(CLUB_COMPETITIONS).map(([q, name]): Candidate => ({
    id: `wd-champions-${q}`, template: "club-champions", params: [q], category: "competitions", min: 5, max: 120, sortByCount: true,
    text: `Name a club that has won ${the(name)}.`,
    query: `${SELECT} (COUNT(DISTINCT ?season) AS ?n) WHERE { ?season wdt:P3450 wd:${q} ; wdt:P1346 ?x . ?x wikibase:sitelinks ?sl . ${LABELS} } GROUP BY ?x ?xLabel ?sl`,
  }));
  const nations = Object.entries(NATIONAL_COMPETITIONS).map(([q, name]): Candidate => ({
    id: `wd-nations-${q}`, template: "national-champions", params: [q], category: "international", min: 4, max: 60, sortByCount: true,
    text: `Name a country that has won the ${name}.`,
    query: `${SELECT} (COUNT(DISTINCT ?edition) AS ?n) WHERE { ?edition wdt:P3450 wd:${q} ; wdt:P1346 ?x . ?x wikibase:sitelinks ?sl . ${LABELS} } GROUP BY ?x ?xLabel ?sl`,
  }));
  const managers = Object.entries(CLUBS).map(([q, name]): Candidate => ({
    id: `wd-managers-${q}`, template: "club-managers", params: [q], category: "managers", min: 8, max: 90,
    text: `Name someone who has been head coach of ${name} (including caretaker spells).`,
    query: `${SELECT} WHERE { wd:${q} p:P286 ?st . ?st ps:P286 ?x . ?x wikibase:sitelinks ?sl . ${LABELS} } GROUP BY ?x ?xLabel ?sl`,
  }));
  // Interleave so each run gets a mix of templates.
  const lists = [awards, champions, nations, managers, both];
  const out: Candidate[] = [];
  for (let i = 0; out.length < lists.reduce((t, l) => t + l.length, 0); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

// ---------- fetching ----------

const ENDPOINT = "https://query.wikidata.org/sparql";
const USER_AGENT = "RABONA-question-builder/1.0 (daily football trivia; https://github.com/ba5mon/rabona)";
const GAP_MS = 1500; // be polite: Wikidata rate-limits bursts
let lastRequest = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Row = Record<string, { value: string } | undefined>;
async function sparql(query: string): Promise<Row[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastRequest + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const url = new URL(ENDPOINT);
    url.searchParams.set("query", query);
    const res = await fetch(url, {
      headers: { Accept: "application/sparql-results+json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(60_000),
      cache: "no-store",
    }).catch(() => null);
    if (res?.ok) return ((await res.json()) as { results: { bindings: Row[] } }).results.bindings;
    // 429 / 5xx / network: back off and retry (Retry-After when given).
    const retryAfter = Number(res?.headers.get("retry-after")) || 0;
    await sleep(Math.max(retryAfter * 1000, 3000 * (attempt + 1)));
  }
  throw new Error("Wikidata didn't respond after several tries.");
}

/** "Brazil national football team" → "Brazil", "Arsenal F.C." → "Arsenal"; strips "(footballer)" disambiguators. */
function cleanName(s: string): string {
  return s
    .replace(/\s+(men's\s+)?national\s+(association\s+)?(football|soccer)\s+team$/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+(A\.)?F\.\s?C\.?$|\s+A?FC$|\s+C\.\s?F\.?$/, "") // "Manchester United F.C." → "Manchester United"
    .replace(/\|/g, "/")
    .trim();
}

const NOISY_ALIAS = /national|nazionale|nationale|selecci[oó]n|sele[cç][aã]o|fu(ß|ss)ball|f[uú]tbol|voetbal|calcio|football|soccer|club de|team of/i;

export interface Fetched {
  answers: string[];
  count: number;
  /** English Wikipedia article of each answer (normalized answer key → title), for familiarity data. */
  titles: Record<string, string>;
}

/** "https://en.wikipedia.org/wiki/Lionel_Messi" → "Lionel Messi" */
function articleTitle(url: string | undefined): string | null {
  const m = url?.match(/\/wiki\/(.+)$/);
  if (!m) return null;
  try { return decodeURIComponent(m[1]).replace(/_/g, " "); } catch { return null; }
}

/** Run a candidate's query and turn the rows into answer strings ("Canonical|alias|…", most famous first). */
export async function fetchAnswers(c: Candidate): Promise<Fetched> {
  const rows = await sparql(c.query);
  const items = rows
    .map((r) => ({
      id: r.x?.value ?? "",
      label: cleanName(r.xLabel?.value ?? ""),
      fame: Number(r.sl?.value ?? 0),
      count: Number(r.n?.value ?? 0),
      aliases: [...(r.alts?.value ?? "").split("|"), ...(r.other?.value ?? "").split("|")].map(cleanName),
      article: articleTitle(r.enwiki?.value),
    }))
    // An item with no English label comes back as its id ("Q12345"): unusable as an answer.
    .filter((x) => x.label && !/^Q\d+$/.test(x.label))
    .sort((a, b) => (c.sortByCount ? b.count - a.count : 0) || b.fame - a.fame || a.label.localeCompare(b.label));

  const seen = new Set<string>();
  const answers: string[] = [];
  const titles: Record<string, string> = {};
  for (const it of items) {
    const key = normalize(it.label);
    if (!key || seen.has(key)) continue; // same name twice (rare): keep the more famous one
    seen.add(key);
    if (it.article) titles[key] = it.article;
    const aliasKeys = new Set([key]);
    const aliases: string[] = [];
    for (const a of it.aliases) {
      const k = normalize(a);
      if (!a || k.length < 3 || /^\d+$/.test(k) || aliasKeys.has(k)) continue;
      // Long descriptive names ("Argentinische Fußballnationalmannschaft") add noise, not matches.
      if (a.split(/\s+/).length > 4 || NOISY_ALIAS.test(a)) continue;
      aliasKeys.add(k);
      aliases.push(a);
      if (aliases.length >= 8) break;
    }
    answers.push([it.label, ...aliases].join("|"));
  }
  // An alias shared by two answers ("City" for Manchester City and Leicester City) is ambiguous: drop it.
  const uses = new Map<string, number>();
  for (const a of answers) for (const part of a.split("|")) uses.set(normalize(part), (uses.get(normalize(part)) ?? 0) + 1);
  const clean = answers.map((a) => {
    const [label, ...aliases] = a.split("|");
    return [label, ...aliases.filter((x) => uses.get(normalize(x)) === 1)].join("|");
  });
  return { answers: clean, count: clean.length, titles };
}

/** Easier when there are many accepted answers. */
export function difficultyFor(count: number): 1 | 2 | 3 {
  return count >= 40 ? 1 : count >= 15 ? 2 : 3;
}
