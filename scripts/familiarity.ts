// Run: npm run kb:familiarity — measures how familiar every accepted answer is, from English Wikipedia.
//
// For each answer it finds the Wikipedia article and sums its pageviews over the last 12 complete months.
// Exact titles are looked up 50 at a time; answers without a fitting exact page are searched with a hint
// from the question (footballer, football club, national team, stadium). A page only counts when its
// Wikipedia short description fits (e.g. "Argentine footballer"), so "Barcelona" becomes FC Barcelona,
// not the city. Hand corrections live in scripts/familiarity-titles.json ("kind:Answer": "Article title",
// or null for "no article"). Output: src/server/kb/familiarity.json, read by src/server/kb/tiers.ts.
//
//   npm run kb:familiarity            all questions
//   npm run kb:familiarity -- <qid>   one question (keeps the others)
//   npm run kb:familiarity -- --review  print answers whose match looks doubtful
import { promises as fs } from "fs";
import path from "path";
import { COMPILED } from "../src/server/kb/matcher";
import { normalize } from "../src/server/kb/normalize";
import { answerKind, type AnswerKind } from "../src/server/kb/kinds";

const UA = "RABONA-familiarity/1.0 (https://github.com/ba5mon/rabona; football quiz question bank)";
const OUT = path.join(process.cwd(), "src/server/kb/familiarity.json");
const FIXES = path.join(process.cwd(), "scripts/familiarity-titles.json");

export interface FamiliarityEntry { title: string | null; description: string; views: number }
type FamiliarityFile = Record<string, Record<string, FamiliarityEntry>>;

const HINT: Record<AnswerKind, string> = {
  person: "footballer",
  club: "football club",
  nation: "national football team",
  women: "women's national football team",
  stadium: "stadium",
  football: "football",
  none: "",
};

/** A page counts only if its Wikipedia short description says it is the right kind of thing. */
const DESCRIBES: Record<AnswerKind, RegExp> = {
  person: /football|soccer|futebol|coach|manager|goalkeeper|striker|midfielder|defender|forward|winger/i,
  club: /football|soccer|futebol/i, // not "sports club": that is the multi-sport parent (Galatasaray S.K.)
  nation: /national|football|soccer/i, // the title must also say "national" (see usable)
  women: /national|football|soccer/i, // the title must also say "women" (see usable)
  stadium: /stadium|ground|arena|venue|estadio|stade|football|sports|multi-purpose|park/i,
  football: /football|soccer|national|club/i,
  none: /$^/,
};
/** Other sports called football (or sharing a name with a footballer): never the right page. */
const OTHER_SPORT = /american football|australian rules|gridiron|rugby|basketball|ice hockey|cricket|baseball|college/i;
const BAD_TITLE = /rivalry|trophy|award|^list of|season|squad|derby|supercup|super cup|^\d{4}|in international football|reserves|youth|under-\d|\bu-?\d\d\b| (ii|b)$/i;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string, tries = 5): Promise<unknown> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
    if (res.ok) {
      const text = await res.text();
      try { return JSON.parse(text); } catch { /* rate-limit page served as 200: retry */ }
    } else if (res.status === 404) return null;
    if (i >= tries) throw new Error(`${res.status} ${url}`);
    await sleep(2000 * 2 ** i);
  }
}

interface Page { title: string; index?: number; description?: string; pageprops?: { disambiguation?: string }; missing?: string }
interface QueryResult {
  query?: { pages?: Record<string, Page>; normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[] };
}

const API = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=1&redirects=1&prop=description|pageprops&ppprop=disambiguation";

/** `exact`: the page was asked for by title, so a missing short description is accepted (many team pages have none). */
const usable = (p: Page | undefined, kind: AnswerKind, exact = false): p is Page =>
  !!p && p.missing === undefined && !p.pageprops?.disambiguation && !BAD_TITLE.test(p.title) &&
  (DESCRIBES[kind].test(p.description ?? "") || (exact && !p.description)) && !OTHER_SPORT.test(`${p.title} ${p.description ?? ""}`) &&
  (kind === "women" ? /women/i.test(p.title) : !/women|ladies|femenino|feminile/i.test(p.title)) && (kind !== "nation" || /national/i.test(p.title));

/** Exact-title lookups, 50 per request. Returns requested title → final page (after normalisation and redirects). */
async function exactPages(titles: string[]): Promise<Map<string, Page>> {
  const out = new Map<string, Page>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const r = (await getJson(`${API}&titles=${encodeURIComponent(batch.join("|"))}`)) as QueryResult | null;
    const byTitle = new Map(Object.values(r?.query?.pages ?? {}).map((p) => [p.title, p]));
    const norm = new Map((r?.query?.normalized ?? []).map((n) => [n.from, n.to]));
    const redir = new Map((r?.query?.redirects ?? []).map((n) => [n.from, n.to]));
    for (const t of batch) {
      let final = norm.get(t) ?? t;
      final = redir.get(final) ?? final;
      const p = byTitle.get(final);
      if (p) out.set(t, p);
    }
    await sleep(500);
  }
  return out;
}

async function searchPage(name: string, kind: AnswerKind): Promise<Page | null> {
  const q = `${name} ${HINT[kind]}`.trim();
  const r = (await getJson(`${API}&generator=search&gsrlimit=8&gsrsearch=${encodeURIComponent(q)}`)) as QueryResult | null;
  const hits = Object.values(r?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const want = normalize(name).split(" ").filter((t) => t.length >= 3);
  const fits = hits.filter((h) => usable(h, kind) && (want.length === 0 || want.some((w) => normalize(h.title).includes(w))));
  // Search order decides between equals: the exact title, then "Ronaldo (Brazilian footballer)"-style titles,
  // then any title starting with the answer ("Arsenal F.C." for "Arsenal"), then the best fitting hit.
  const n = normalize(name);
  const t = (h: Page) => normalize(h.title);
  return fits.find((h) => t(h) === n) ?? fits.find((h) => h.title.toLowerCase().startsWith(`${name.toLowerCase()} (`))
    ?? fits.find((h) => t(h).startsWith(n)) ?? fits[0] ?? null;
}

function monthRange(): [string, string] {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last day of the previous month
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const f = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  return [`${f(start)}00`, `${f(end)}00`];
}

/**
 * Typical yearly views: the median month × 12 (or of the last three months, if higher). A median ignores one-off spikes (a death, a transfer saga,
 * a viral moment) that would otherwise make an answer look far more familiar than it is.
 */
async function views(title: string, [a, b]: [string, string]): Promise<number> {
  const t = encodeURIComponent(title.replace(/ /g, "_"));
  const r = (await getJson(
    `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/monthly/${a}/${b}`,
  )) as { items?: { views: number }[] } | null;
  const months = (r?.items ?? []).map((x) => x.views);
  if (!months.length) return 0;
  const median = (xs: number[]) => {
    const v = [...xs].sort((x, y) => x - y), mid = v.length >> 1;
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  };
  // An article renamed during the year only collects views under its new title from the move on,
  // so the median of the last three months counts too.
  return Math.round(Math.max(median(months), median(months.slice(-3))) * 12);
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fs.readFile(file, "utf8")) as T; } catch { return fallback; }
}

async function review() {
  const data = await readJson<FamiliarityFile>(OUT, {});
  for (const q of COMPILED.values()) {
    const kind = answerKind(q.text);
    for (const a of q.answers) {
      const e = data[q.id]?.[a.key];
      if (!e) { console.log(`${q.id}\tMISSING\t${a.display}`); continue; }
      if (kind === "none") continue;
      const starts = e.title && normalize(e.title).startsWith(normalize(a.display));
      if (!e.title || !starts) console.log(`${q.id}\t${kind}:${a.display}\t→ ${e.title ?? "—"}\t(${e.description})\t${e.views}`);
    }
  }
}

async function main() {
  if (process.argv.includes("--review")) return review();
  const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const fixes = await readJson<Record<string, string | null>>(FIXES, {});
  const existing = await readJson<FamiliarityFile>(OUT, {});

  const jobs: { qid: string; key: string; name: string; kind: AnswerKind }[] = [];
  for (const q of COMPILED.values()) {
    if (only && q.id !== only) continue;
    const kind = answerKind(q.text);
    for (const a of q.answers) jobs.push({ qid: q.id, key: a.key, name: a.display, kind });
  }
  const lookups = new Map<string, { name: string; kind: AnswerKind; page: Page | null; fixed: boolean }>();
  for (const j of jobs) lookups.set(`${j.kind}:${j.name}`, { name: j.name, kind: j.kind, page: null, fixed: false });

  // 1. Hand corrections and exact titles (batched).
  const exactFor = (l: { name: string; kind: AnswerKind }) =>
    l.kind === "nation" ? [`${l.name} national football team`, `${l.name} men's national soccer team`]
    : l.kind === "women" ? [`${l.name} women's national football team`, `${l.name} women's national soccer team`]
    : [l.name];
  const wanted = new Set<string>();
  for (const [id, l] of lookups) {
    if (id in fixes) { l.fixed = true; if (fixes[id]) wanted.add(fixes[id]!); continue; }
    if (l.kind !== "none") exactFor(l).forEach((t) => wanted.add(t));
  }
  const exact = await exactPages([...wanted]);
  for (const [id, l] of lookups) {
    if (l.fixed) { l.page = fixes[id] ? exact.get(fixes[id]!) ?? null : null; continue; }
    if (l.kind === "none") continue;
    l.page = exactFor(l).map((t) => exact.get(t)).find((p) => usable(p, l.kind, true)) ?? null;
  }

  // 2. Search for the rest, one request at a time.
  const rest = [...lookups.values()].filter((l) => !l.fixed && !l.page && l.kind !== "none");
  console.error(`${lookups.size} answers: ${lookups.size - rest.length} resolved directly, searching ${rest.length}…`);
  for (const l of rest) {
    l.page = await searchPage(l.name, l.kind).catch(() => null);
    await sleep(300);
  }

  // 3. Pageviews, per distinct article.
  const range = monthRange();
  const titles = [...new Set([...lookups.values()].flatMap((l) => (l.page ? [l.page.title] : [])))];
  const viewsBy = new Map<string, number>();
  console.error(`fetching pageviews for ${titles.length} articles (${range.join("–")})…`);
  for (let i = 0; i < titles.length; i += 3) {
    await Promise.all(titles.slice(i, i + 3).map(async (t) => viewsBy.set(t, await views(t, range).catch(() => 0))));
    await sleep(150);
  }

  const out: FamiliarityFile = only ? existing : {};
  for (const j of jobs) {
    const l = lookups.get(`${j.kind}:${j.name}`)!;
    (out[j.qid] ??= {})[j.key] = {
      title: l.page?.title ?? null,
      description: l.page?.description ?? "",
      views: l.page ? viewsBy.get(l.page.title) ?? 0 : 0,
    };
  }
  // Stable order: questions and answers as in the bank.
  const sorted: FamiliarityFile = {};
  for (const q of COMPILED.values()) {
    if (!out[q.id]) continue;
    sorted[q.id] = {};
    for (const a of q.answers) if (out[q.id][a.key]) sorted[q.id][a.key] = out[q.id][a.key];
  }
  await fs.writeFile(OUT, JSON.stringify(sorted, null, 1) + "\n");
  console.error(`wrote ${path.relative(process.cwd(), OUT)}; run with --review to list doubtful matches`);
}

main().catch((e) => { console.error(e); process.exit(1); });
