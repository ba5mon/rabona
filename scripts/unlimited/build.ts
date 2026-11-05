// Run: npm run kb:unlimited — builds two question banks from Wikidata (CC0), with Wikipedia readership for fixed
// rarity tiers: the Unlimited-only bank (src/server/kb/unlimited-bank.json, more than 10 answers each) and the daily
// reserve (src/server/kb/daily-reserve.json, at least 6), which the daily schedule uses once each, never repeating.
// scripts/unlimited/assignments.json records which bank each question belongs to; it never changes for a question.
// `--refresh` refetches the club, coach, award, goalkeeper and stadium lists (new transfers) before building.
//
// Question families, every one with more than 10 accepted answers:
//   - players who played for two of ~90 big clubs                       ("…for both X and Y.")
//   - internationals of a national team who played for a club            ("…a Brazil international who has played for X.")
//   - head coaches of a club or national team (caretakers included)
//   - winners of a football award
//   - goalkeepers who played for a club; big football stadiums by country
// Everything Wikidata returns is cached in .cache/unlimited (delete it to refetch). Lists that overlap a
// question already in the daily bank are skipped. Re-run every few months to pick up new transfers.
import { promises as fs } from "fs";
import path from "path";
import { COMPILED, compile } from "../../src/server/kb/matcher";
import { normalize } from "../../src/server/kb/normalize";
import { viewsFor } from "../../src/server/kb/pageviews";

const UA = "RABONA-question-builder/1.0 (https://github.com/ba5mon/rabona; football quiz)";
const CACHE = path.join(process.cwd(), ".cache/unlimited");
const OUT = path.join(process.cwd(), "src/server/kb/unlimited-bank.json");
const OUT_DAILY = path.join(process.cwd(), "src/server/kb/daily-reserve.json");
const ASSIGN = path.join(process.cwd(), "scripts/unlimited/assignments.json");
const VIEWS = path.join(process.cwd(), "scripts/unlimited/views.json");
const VIEWS_MINUTES = Number(process.env.UNLIMITED_VIEWS_MINUTES ?? 20);
const TARGET = Number(process.env.UNLIMITED_TARGET ?? 1000);
const MIN_ANSWERS = 11; // Unlimited: "more than 10"
const MIN_DAILY = 6; // daily reserve: as for harvested questions
/** Kinds of question used: players' clubs and national teams, and goalkeepers, are well covered on Wikidata. */
const RELIABLE = new Set(["both", "international", "gk"]);
const MAX_ANSWERS = 300; // broader than this is no longer a fair question

/** Big clubs (Wikidata id → name as asked). Checked against Wikidata labels by `--check`. */
const CLUBS: Record<string, string> = {
  Q8682: "Real Madrid", Q7156: "Barcelona", Q18656: "Manchester United", Q1130849: "Liverpool", Q1422: "Juventus",
  Q1543: "AC Milan", Q9617: "Arsenal", Q15789: "Bayern Munich", Q631: "Inter", Q2641: "Napoli", Q50602: "Manchester City",
  Q9616: "Chelsea", Q8701: "Atlético Madrid", Q81888: "Ajax", Q2739: "Roma", Q5794: "Everton", Q18711: "Aston Villa",
  Q38245: "Eintracht Frankfurt", Q483020: "Paris Saint-Germain", Q18741: "Tottenham Hotspur", Q2609: "Lazio",
  Q41420: "Borussia Dortmund", Q2052: "Fiorentina", Q18716: "Newcastle United", Q19481: "Leicester City",
  Q10333: "Valencia", Q128446: "Porto", Q495299: "Galatasaray", Q131499: "Benfica", Q1886: "Atalanta",
  Q104761: "Bayer Leverkusen", Q1893: "Bologna", Q8687: "Athletic Bilbao", Q32494: "Schalke 04", Q2074: "Genoa",
  Q4512: "VfB Stuttgart", Q10329: "Sevilla", Q18747: "West Ham United", Q1128631: "Leeds United", Q172567: "Beşiktaş",
  Q1457: "Sampdoria", Q19500: "Wolverhampton Wanderers", Q101959: "Borussia Mönchengladbach", Q132885: "Marseille",
  Q134241: "Feyenoord", Q2693: "Parma", Q2768: "Torino", Q11938: "PSV Eindhoven", Q18708: "Fulham",
  Q18732: "Southampton", Q19467: "Crystal Palace", Q179075: "Dynamo Kyiv", Q180305: "Monaco",
  Q18744: "West Bromwich Albion", Q29108: "Zenit Saint Petersburg", Q51976: "Werder Bremen", Q8780: "Espanyol",
  Q75729: "Sporting CP", Q704: "Lyon", Q12297: "Villarreal", Q18739: "Sunderland", Q19593: "Celtic",
  Q101859: "VfL Wolfsburg", Q2798: "Udinese", Q10315: "Real Sociedad", Q19490: "Nottingham Forest", Q19597: "Rangers",
  Q15799: "River Plate", Q170703: "Boca Juniors", Q51974: "Hamburger SV", Q8723: "Real Betis", Q17479: "Flamengo",
  Q35933: "Corinthians", Q38568: "São Paulo", Q80964: "Palmeiras", Q80955: "Santos", Q187528: "Anderlecht",
  Q176371: "CSKA Moscow", Q29112: "Spartak Moscow", Q173009: "Red Star Belgrade", Q172969: "Shakhtar Donetsk",
  Q8749: "Celta Vigo", Q102720: "Hertha BSC", Q104770: "1. FC Köln", Q19446: "Blackburn Rovers",
  Q19451: "Bolton Wanderers", Q18736: "Stoke City", Q2714: "Watford", Q19453: "Brighton & Hove Albion",
  Q19516: "Lille", Q172476: "Bordeaux", Q702455: "RB Leipzig", Q482764: "Al Nassr",
};

/** Senior men's national teams (Wikidata id → name as asked: "a Brazil international"). */
const NATIONS: Record<string, string> = {
  Q43310: "Germany", Q47774: "France", Q83459: "Brazil", Q676899: "Italy", Q47762: "England", Q42267: "Spain",
  Q79800: "Argentina", Q267245: "Portugal", Q47050: "Netherlands", Q134916: "Uruguay", Q165141: "Switzerland",
  Q134479: "Croatia", Q166776: "Belgium", Q164089: "Mexico", Q166196: "Poland", Q170566: "Japan", Q726080: "Russia",
  Q164134: "United States", Q160826: "Sweden", Q131785: "Denmark", Q172014: "Ghana", Q543842: "South Korea",
  Q34044: "Scotland", Q134925: "Greece", Q181903: "Algeria", Q212564: "Colombia", Q268208: "Australia",
  Q27971: "Tunisia", Q184602: "Iran", Q483856: "Turkey", Q483868: "Czech Republic", Q170403: "Ukraine", Q172025: "Chile",
  Q28089: "Egypt", Q163534: "Austria", Q170561: "Hungary", Q181930: "Nigeria", Q182740: "Serbia", Q207337: "Morocco",
  Q170327: "South Africa", Q189198: "Iceland", Q194387: "Costa Rica", Q207441: "Senegal", Q175309: "Cameroon",
  Q181190: "Bosnia and Herzegovina", Q184387: "Norway", Q172020: "Paraguay", Q180857: "Wales", Q168397: "Romania",
  Q189723: "Saudi Arabia", Q175145: "Ivory Coast", Q189275: "Soviet Union", Q212166: "Peru", Q232731: "Qatar",
  Q163547: "Republic of Ireland", Q172221: "Slovenia", Q174512: "Slovakia", Q987584: "Ecuador", Q175315: "New Zealand",
  Q223748: "Panama", Q208635: "Canada", Q186262: "Albania", Q186268: "Georgia", Q186532: "Finland",
  Q180187: "Honduras", Q180845: "Bulgaria", Q190978: "Northern Ireland", Q188363: "Yugoslavia", Q270080: "DR Congo",
  Q191406: "Israel", Q189018: "Montenegro",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastSparql = 0;

/**
 * Every statement of a property, not just the best-ranked ones. `wdt:` only returns "truthy" statements, and
 * Wikidata marks a player's current club as preferred, which hides all their earlier clubs (Lewandowski came
 * back as Chicago Fire only).
 */
const stmt = (prop: string) => `p:${prop}/ps:${prop}`;

async function cached<T>(name: string, fetcher: () => Promise<T>): Promise<T> {
  const file = path.join(CACHE, `${name}.json`);
  try { return JSON.parse(await fs.readFile(file, "utf8")) as T; } catch { /* not cached yet */ }
  const data = await fetcher();
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
  return data;
}

type Row = Record<string, { value: string } | undefined>;
async function sparql(query: string): Promise<Row[]> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastSparql + 1500 - Date.now();
    if (wait > 0) await sleep(wait);
    lastSparql = Date.now();
    const url = new URL("https://query.wikidata.org/sparql");
    url.searchParams.set("query", query);
    const res = await fetch(url, { headers: { Accept: "application/sparql-results+json", "User-Agent": UA }, signal: AbortSignal.timeout(90_000) }).catch(() => null);
    // A query that runs out of time on Wikidata's side comes back cut off mid-stream: retry it.
    const body = res?.ok ? await res.json().catch(() => null) as { results: { bindings: Row[] } } | null : null;
    if (body) return body.results.bindings;
    await sleep((Number(res?.headers.get("retry-after")) || 5 * (attempt + 1)) * 1000);
  }
  throw new Error("Wikidata didn't respond");
}
const qid = (v: string | undefined) => (v ? v.slice(v.lastIndexOf("/") + 1) : "");

interface Entity { label: string; aliases: string[]; enwiki: string | null }
/** Labels (English first, a few other languages as aliases) and English Wikipedia title, 50 ids per request. */
async function entities(ids: string[]): Promise<Record<string, Entity>> {
  const out: Record<string, Entity> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const got = await cached(`ent-${batch[0]}-${batch.length}-${batch[batch.length - 1]}`, async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        const url = new URL("https://www.wikidata.org/w/api.php");
        Object.entries({ action: "wbgetentities", ids: batch.join("|"), props: "labels|aliases|sitelinks", languages: "en|es|pt|fr|it|de|nl", sitefilter: "enwiki", format: "json" })
          .forEach(([k, v]) => url.searchParams.set(k, v));
        const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) }).catch(() => null);
        if (res?.ok) {
          const text = await res.text();
          try { return JSON.parse(text).entities as Record<string, { labels?: Record<string, { value: string }>; aliases?: Record<string, { value: string }[]>; sitelinks?: { enwiki?: { title: string } } }>; } catch { /* rate-limit page */ }
        }
        await sleep(3000 * (attempt + 1));
      }
      throw new Error("Wikidata entities didn't respond");
    });
    for (const [id, e] of Object.entries(got)) {
      const en = e.labels?.en?.value;
      if (!en) continue;
      const other = ["es", "pt", "fr", "it", "de", "nl"].map((l) => e.labels?.[l]?.value).filter((x): x is string => !!x);
      out[id] = { label: en, aliases: [...(e.aliases?.en ?? []).map((a) => a.value), ...other], enwiki: e.sitelinks?.enwiki?.title ?? null };
    }
    if (i % 1000 === 0) console.error(`  entities ${i}/${ids.length}`);
    await sleep(200);
  }
  return out;
}

/** "Brazil national football team" → "Brazil", "Arsenal F.C." → "Arsenal"; strips "(footballer)" disambiguators. */
function cleanName(s: string): string {
  return s
    .replace(/\s+(men's\s+)?national\s+(association\s+)?(football|soccer)\s+team$/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+(A\.)?F\.\s?C\.?$|\s+A?FC$|\s+C\.\s?F\.?$/, "")
    .replace(/\|/g, "/")
    .trim();
}
const NOISY_ALIAS = /national|nazionale|nationale|selecci[oó]n|sele[cç][aã]o|fu(ß|ss)ball|f[uú]tbol|voetbal|calcio|football|soccer|club de|team of/i;

interface Candidate { id: string; category: string; text: string; family: string; people: string[]; fame: number }
interface Built { id: string; category: string; difficulty: 1 | 2 | 3; text: string; answers: string[]; views: Record<string, number> }

async function main() {
  const check = process.argv.includes("--check");
  if (process.argv.includes("--refresh")) {
    // Fresh lists from Wikidata (new transfers, coaches, winners); names and readership stay cached.
    for (const f of await fs.readdir(CACHE).catch(() => [] as string[])) {
      if (/^(club-|club2-|coached|coaches|awards|goalkeepers|stadiums)/.test(f)) await fs.unlink(path.join(CACHE, f));
    }
  }
  const teamIds = [...Object.keys(CLUBS), ...Object.keys(NATIONS)];
  if (check) {
    const ents = await entities(teamIds);
    for (const id of teamIds) console.log(id, (CLUBS[id] ?? NATIONS[id]).padEnd(26), "→", ents[id]?.label ?? "MISSING");
    return;
  }

  // 1. Every footballer of each club, with the teams they played for (clubs and national teams), and their fame.
  const teams = new Set(teamIds);
  const fame = new Map<string, number>();
  const teamsOf = new Map<string, Set<string>>();
  let n = 0;
  // Wikidata often records a coach's jobs as clubs he played for (Udo Lattek: Bayern and Barcelona). A real
  // playing spell nearly always has dates or appearances, so a bare link to a club the person coached is dropped.
  const coached = new Set((await cached("coached", () => sparql(
    `SELECT DISTINCT ?p ?t WHERE { VALUES ?t { ${teamIds.map((t) => `wd:${t}`).join(" ")} } { ?t p:P286/ps:P286 ?p } UNION { ?p p:P6087/ps:P6087 ?t } }`,
  ))).map((r) => `${qid(r.p?.value)}:${qid(r.t?.value)}`));
  const bare = new Set<string>(); // person:team links with no dates or appearances
  const dated = new Set<string>();
  for (const club of Object.keys(CLUBS)) {
    const rows = await cached(`club2-${club}`, () => sparql(
      `SELECT DISTINCT ?p ?sl ?t ?d WHERE { ?p ${stmt("P54")} wd:${club} ; ${stmt("P106")} wd:Q937857 ; wikibase:sitelinks ?sl ; p:P54 ?s . ?s ps:P54 ?t . ` +
        `BIND(EXISTS { ?s pq:P580|pq:P582|pq:P1350 ?x } AS ?d) }`,
    ));
    for (const r of rows) {
      const p = qid(r.p?.value), t = qid(r.t?.value);
      fame.set(p, Number(r.sl?.value ?? 0));
      if (!teams.has(t)) continue;
      (r.d?.value === "true" ? dated : bare).add(`${p}:${t}`);
      (teamsOf.get(p) ?? teamsOf.set(p, new Set()).get(p)!).add(t);
    }
    if (++n % 10 === 0) console.error(`clubs ${n}/${Object.keys(CLUBS).length}`);
  }
  let dropped = 0;
  for (const [p, ts] of teamsOf) for (const t of [...ts]) {
    const k = `${p}:${t}`;
    if (coached.has(k) && bare.has(k) && !dated.has(k)) { ts.delete(t); dropped++; }
  }
  console.error(`dropped ${dropped} club links that look like coaching jobs`);

  const candidates: Candidate[] = [];
  const clubIds = Object.keys(CLUBS);
  const members = (pred: (ts: Set<string>) => boolean) => [...teamsOf].filter(([, ts]) => pred(ts)).map(([p]) => p);
  const byClub = new Map(clubIds.map((c) => [c, members((ts) => ts.has(c))]));
  // Pairs of clubs.
  for (let i = 0; i < clubIds.length; i++) for (let j = i + 1; j < clubIds.length; j++) {
    const [a, b] = [clubIds[i], clubIds[j]];
    const people = byClub.get(a)!.filter((p) => teamsOf.get(p)!.has(b));
    candidates.push({ id: `ul-both-${a}-${b}`, category: "transfers", family: "both", people, fame: 0,
      text: `Name a player who has played for both ${CLUBS[a]} and ${CLUBS[b]}.` });
  }
  // A national team's internationals at a club.
  for (const c of clubIds) for (const [nt, nation] of Object.entries(NATIONS)) {
    const people = byClub.get(c)!.filter((p) => teamsOf.get(p)!.has(nt));
    candidates.push({ id: `ul-intl-${nt}-${c}`, category: "international", family: "international", people, fame: 0,
      text: `Name a ${nation} international who has played for ${CLUBS[c]}.` });
  }
  // Head coaches of clubs and national teams.
  const coachRows = await cached("coaches", () => sparql(
    `SELECT ?team ?x ?sl WHERE { VALUES ?team { ${teamIds.map((t) => `wd:${t}`).join(" ")} } ?team p:P286 ?st . ?st ps:P286 ?x . ?x wikibase:sitelinks ?sl . }`,
  ));
  const coaches = new Map<string, Set<string>>();
  for (const r of coachRows) {
    const t = qid(r.team?.value), x = qid(r.x?.value);
    fame.set(x, Math.max(fame.get(x) ?? 0, Number(r.sl?.value ?? 0)));
    (coaches.get(t) ?? coaches.set(t, new Set()).get(t)!).add(x);
  }
  for (const [t, xs] of coaches) {
    const isNation = t in NATIONS;
    candidates.push({ id: `ul-coach-${t}`, category: "managers", family: "coach", people: [...xs], fame: 0,
      text: isNation ? `Name someone who has been head coach of the ${NATIONS[t]} national team (including caretaker spells).`
        : `Name someone who has been head coach of ${CLUBS[t]} (including caretaker spells).` });
  }
  // Football awards (sport: association football) with more than 10 footballer winners.
  const awardRows = await cached("awards", () => sparql(
    `SELECT ?a ?aLabel ?x ?sl WHERE { { SELECT ?a WHERE { ?y wdt:P166 ?a ; wdt:P106 wd:Q937857 . ?a wdt:P641 wd:Q2736 . } GROUP BY ?a HAVING(COUNT(DISTINCT ?y) > 10) } ?x ${stmt("P166")} ?a ; wdt:P106 wd:Q937857 ; wikibase:sitelinks ?sl . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`,
  ));
  const awards = new Map<string, { name: string; people: Set<string> }>();
  for (const r of awardRows) {
    const a = qid(r.a?.value), x = qid(r.x?.value);
    fame.set(x, Math.max(fame.get(x) ?? 0, Number(r.sl?.value ?? 0)));
    const name = r.aLabel?.value ?? a;
    if (/^Q\d+$/.test(name)) continue;
    (awards.get(a) ?? awards.set(a, { name, people: new Set() }).get(a)!).people.add(x);
  }
  for (const [a, { name, people }] of awards) {
    const the = /^(the )/i.test(name) ? name : `the ${name}`;
    candidates.push({ id: `ul-award-${a}`, category: "awards", family: "award", people: [...people], fame: 0, text: `Name a winner of ${the}.` });
  }

  // Goalkeepers who played for a club.
  const keeperRows = await cached("goalkeepers", async () => {
    const ids = Object.keys(CLUBS), rows: Row[] = [];
    for (let i = 0; i < ids.length; i += 10) { // in batches: all clubs at once times out on Wikidata's side
      rows.push(...await sparql(
        `SELECT DISTINCT ?p ?sl ?club WHERE { VALUES ?club { ${ids.slice(i, i + 10).map((c) => `wd:${c}`).join(" ")} } ?p ${stmt("P54")} ?club ; ${stmt("P413")} wd:Q201330 ; wikibase:sitelinks ?sl . }`,
      ));
    }
    return rows;
  });
  const keepers = new Map<string, Set<string>>();
  for (const r of keeperRows) {
    const c = qid(r.club?.value), p = qid(r.p?.value);
    fame.set(p, Math.max(fame.get(p) ?? 0, Number(r.sl?.value ?? 0)));
    (keepers.get(c) ?? keepers.set(c, new Set()).get(c)!).add(p);
  }
  for (const [c, ps] of keepers) {
    candidates.push({ id: `ul-gk-${c}`, category: "players", family: "gk", people: [...ps], fame: 0, text: `Name a goalkeeper who has played for ${CLUBS[c]}.` });
  }
  // Big football stadiums (home ground of a club, room for 20,000+) by country.
  const stadiumRows = await cached("stadiums", () => sparql(
    `SELECT DISTINCT ?s ?sl ?country ?countryLabel WHERE { ?club wdt:P31 wd:Q476028 ; wdt:P115 ?s . ?s wdt:P1083 ?cap ; wdt:P17 ?country ; wikibase:sitelinks ?sl . FILTER(?cap >= 20000) SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`,
  ));
  const stadiums = new Map<string, { name: string; ids: Set<string> }>();
  for (const r of stadiumRows) {
    const c = qid(r.country?.value), st = qid(r.s?.value);
    const name = r.countryLabel?.value ?? c;
    if (/^Q\d+$/.test(name)) continue;
    fame.set(st, Math.max(fame.get(st) ?? 0, Number(r.sl?.value ?? 0)));
    (stadiums.get(c) ?? stadiums.set(c, { name, ids: new Set() }).get(c)!).ids.add(st);
  }
  for (const [c, { name, ids }] of stadiums) {
    const where = /^(United|Netherlands|Czech Republic|Republic of|People's Republic|Philippines|Democratic)/.test(name) ? `the ${name}` : name;
    candidates.push({ id: `ul-stadium-${c}`, category: "stadiums", family: "stadium", people: [...ids], fame: 0,
      text: `Name a football stadium in ${where} that holds at least 20,000 fans and is home to a club.` });
  }

  if (process.argv.includes("--analyze")) {
    const by = (min: number, max: number) => candidates.filter((c) => c.people.length >= min && c.people.length <= max);
    for (const fam of [...new Set(candidates.map((c) => c.family))]) {
      const f = candidates.filter((c) => c.family === fam);
      console.log(fam.padEnd(14), "6–10:", f.filter((c) => c.people.length >= 6 && c.people.length <= 10).length, " 11–300:", f.filter((c) => c.people.length >= 11 && c.people.length <= 300).length);
    }
    console.log("total 6–10:", by(6, 10).length, " 11–300:", by(11, 300).length);
    return;
  }

  // Questions already in a bank (they may be scheduled) are kept with fewer answers than a new one needs.
  const KNOWN = new Set(Object.keys(JSON.parse(await fs.readFile(ASSIGN, "utf8").catch(() => "{}")) as Record<string, string>));
  // 2. Keep lists of a fair size from the kinds whose Wikidata lists are complete enough that a correct answer is
  //    never rejected. Head coaches (P286), award winners (P166) and stadium capacities are often missing entries
  //    (e.g. Everton had 8 coaches), so those kinds are built but not used.
  const sized = candidates.filter((c) => RELIABLE.has(c.family) && c.people.length >= (KNOWN.has(c.id) ? 3 : MIN_DAILY) && c.people.length <= MAX_ANSWERS);
  for (const c of sized) {
    const top = c.people.map((p) => fame.get(p) ?? 0).sort((a, b) => b - a).slice(0, 5);
    c.fame = top.reduce((s, x) => s + x, 0) / top.length; // a question is as appealing as its best-known answers
  }
  console.error(`${candidates.length} candidate questions, ${sized.length} with ${MIN_DAILY}–${MAX_ANSWERS} answers`);

  // Names and aliases for everyone who could be an answer.
  const people = [...new Set(sized.flatMap((c) => c.people))];
  const ents = await entities(people);

  const existing = [...COMPILED.values()].map((q) => ({ id: q.id, keys: new Set(q.answers.map((a) => a.key)) }));
  const overlaps = (keys: Set<string>) => existing.find((e) => {
    let shared = 0;
    for (const k of keys) if (e.keys.has(k)) shared++;
    return shared / Math.min(keys.size, e.keys.size) >= 0.6;
  })?.id ?? null;

  // 3. Which bank each question belongs to. Saved, so a question never moves between banks: a daily question
  //    that had been in Unlimited would be spoiled, and an Unlimited one replayed as a daily one is unfair.
  //    New questions go to the daily reserve, except while Unlimited has fewer than TARGET (more than 10 answers).
  let assign: Record<string, "unlimited" | "daily"> = {};
  try { assign = JSON.parse(await fs.readFile(ASSIGN, "utf8")); } catch {
    try { for (const q of JSON.parse(await fs.readFile(OUT, "utf8")) as { id: string }[]) assign[q.id] = "unlimited"; } catch { /* first build */ }
  }
  const built = new Map<string, { c: Candidate; answers: string[] }>();
  for (const c of [...sized].sort((a, b) => b.fame - a.fame)) {
    const b = answersFor(c, ents, fame);
    // A question already in a bank stays, even if fuller lists now make it look like a hand-written one: it may
    // already be scheduled (5 Nov 2026: today's Barcelona-Bayern question vanished from the reserve).
    if (b.answers.length < (assign[c.id] ? 3 : MIN_DAILY) || (!assign[c.id] && overlaps(new Set(b.keys)))) continue;
    built.set(c.id, { c, answers: b.answers });
  }
  const eligible = (family: string) => [...built.values()].filter((x) => x.c.family === family && x.answers.length >= MIN_ANSWERS).length;
  const SHARE: Record<string, number> = { both: 0.55, international: 0.38, gk: 0.07 };
  const unlimitedNow = () => [...built.keys()].filter((id) => assign[id] === "unlimited").length;
  const perFamily: Record<string, number> = {};
  for (const [id, side] of Object.entries(assign)) if (side === "unlimited" && built.has(id)) perFamily[built.get(id)!.c.family] = (perFamily[built.get(id)!.c.family] ?? 0) + 1;
  for (const pass of [0, 1]) {
    for (const [id, { c, answers }] of built) {
      if (unlimitedNow() >= TARGET) break;
      if (assign[id] || answers.length < MIN_ANSWERS) continue;
      if (pass === 0 && (perFamily[c.family] ?? 0) >= (SHARE[c.family] ?? 0.05) * TARGET) continue;
      // Scarce kinds (goalkeepers, coaches, awards, stadiums) are shared: at most half go to Unlimited, so the daily
      // game keeps its variety.
      if ((perFamily[c.family] ?? 0) >= Math.ceil(eligible(c.family) / 2) && !["both", "international"].includes(c.family)) continue;
      assign[id] = "unlimited";
      perFamily[c.family] = (perFamily[c.family] ?? 0) + 1;
    }
  }
  for (const id of built.keys()) assign[id] ??= "daily";
  const sideOf = (id: string) => assign[id];
  // An Unlimited question must keep more than 10 answers; a daily one at least MIN_DAILY.
  const keep = [...built.values()].filter(({ c, answers }) => (sideOf(c.id) === "unlimited" ? answers.length >= MIN_ANSWERS : true));

  // 4. Wikipedia readership for every answer (fixed tiers). Saved in the repo (VIEWS) so every run, including the
  //    weekly job, only fetches what's new; fetching stops after VIEWS_MINUTES, and the next run carries on.
  //    A failed fetch is never saved (it would read as an unread article).
  const titles = [...new Set(keep.flatMap((x) => x.c.people.map((p) => ents[p]?.enwiki).filter((t): t is string => !!t)))];
  let views: Record<string, number> = {};
  try { views = JSON.parse(await fs.readFile(VIEWS, "utf8")); } catch { /* first run */ }
  const missing = titles.filter((t) => !(t in views));
  console.error(`readership: ${titles.length} articles, ${missing.length} to fetch (up to ${VIEWS_MINUTES} min)`);
  const until = Date.now() + VIEWS_MINUTES * 60_000;
  for (let i = 0; i < missing.length && Date.now() < until; i += 200) {
    const got = await viewsFor(missing.slice(i, i + 200), 3);
    for (const [t, v] of got) views[t] = v;
    await fs.writeFile(VIEWS, JSON.stringify(Object.fromEntries(Object.entries(views).sort(([a], [b]) => a.localeCompare(b)))) + "\n");
    console.error(`  views ${Math.min(i + 200, missing.length)}/${missing.length} (${got.size} answered)`);
  }

  // A question uses readership when (nearly) all its answers have it; otherwise all its answers go by Wikidata
  // fame (number of Wikipedia language editions), scaled to read like yearly views. Never a mix of the two.
  let byFame = 0;
  const toBuilt = ({ c, answers }: { c: Candidate; answers: string[] }): Built => {
    const v: Record<string, number> = {};
    const withArticle = c.people.filter((p) => ents[p]?.enwiki);
    const measured = withArticle.filter((p) => ents[p]!.enwiki! in views);
    const real = withArticle.length > 0 && measured.length / withArticle.length >= 0.8;
    if (!real) byFame++;
    for (const p of c.people) {
      const e = ents[p];
      if (!e) continue;
      const n = real ? (e.enwiki ? views[e.enwiki] ?? 0 : 0) : Math.round(Math.pow(fame.get(p) ?? 0, 3.4));
      if (n > 0) v[normalize(cleanName(e.label))] = n;
    }
    const n = answers.length;
    return { id: c.id, category: c.category, difficulty: n >= 40 ? 1 : n >= 15 ? 2 : 3, text: c.text, answers, views: v };
  };
  const unlimited = keep.filter((x) => sideOf(x.c.id) === "unlimited").map(toBuilt);
  const daily = keep.filter((x) => sideOf(x.c.id) === "daily").map(toBuilt);
  // Sanity: everything compiles.
  for (const q of [...unlimited, ...daily]) compile({ ...q, category: q.category as never });
  const sortedAssign = Object.fromEntries(Object.entries(assign).sort(([a], [b]) => a.localeCompare(b)));
  await fs.writeFile(ASSIGN, JSON.stringify(sortedAssign, null, 1) + "\n");
  await fs.writeFile(OUT, JSON.stringify(unlimited) + "\n");
  await fs.writeFile(OUT_DAILY, JSON.stringify(daily) + "\n");
  const count = (qs: Built[]) => `${qs.length} questions, ${qs.reduce((s, q) => s + q.answers.length, 0)} accepted answers`;
  const fams = (qs: Built[]) => JSON.stringify(qs.reduce<Record<string, number>>((m, q) => { const f = q.id.split("-")[1]; m[f] = (m[f] ?? 0) + 1; return m; }, {}));
  console.error(`wrote Unlimited bank: ${count(unlimited)} ${fams(unlimited)}`);
  console.error(`wrote daily reserve: ${count(daily)} ${fams(daily)} (about ${Math.floor(daily.length / 7)} days)`);
  console.error(`tiers from Wikipedia readership for ${unlimited.length + daily.length - byFame} questions, from Wikidata fame for ${byFame} (readership still to fetch)`);
}

/** Answer strings ("Canonical|alias|…", most famous first), like the harvest: ambiguous aliases dropped. */
function answersFor(c: Candidate, ents: Record<string, Entity>, fame: Map<string, number>) {
  const items = c.people
    .map((p) => ({ p, e: ents[p] }))
    .filter((x): x is { p: string; e: Entity } => !!x.e && !/^Q\d+$/.test(x.e.label))
    .sort((a, b) => (fame.get(b.p) ?? 0) - (fame.get(a.p) ?? 0) || a.e.label.localeCompare(b.e.label));
  const seen = new Set<string>();
  const answers: string[] = [];
  const keys: string[] = [];
  for (const { e } of items) {
    const label = cleanName(e.label);
    const key = normalize(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
    const aliasKeys = new Set([key]);
    const aliases: string[] = [];
    for (const raw of e.aliases) {
      const a = cleanName(raw), k = normalize(a);
      if (!a || k.length < 3 || /^\d+$/.test(k) || aliasKeys.has(k) || a.split(/\s+/).length > 4 || NOISY_ALIAS.test(a)) continue;
      aliasKeys.add(k);
      aliases.push(a);
      if (aliases.length >= 8) break;
    }
    answers.push([label, ...aliases].join("|"));
  }
  const uses = new Map<string, number>();
  for (const a of answers) for (const part of a.split("|")) uses.set(normalize(part), (uses.get(normalize(part)) ?? 0) + 1);
  return {
    keys,
    answers: answers.map((a) => {
      const [label, ...aliases] = a.split("|");
      return [label, ...aliases.filter((x) => uses.get(normalize(x)) === 1)].join("|");
    }),
  };
}

main().catch((e) => { console.error(e); process.exit(1); });
