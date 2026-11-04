// Run: npm run kb:unlimited — builds the Unlimited-only question bank (src/server/kb/unlimited-bank.json) from
// Wikidata (CC0), with Wikipedia readership for fixed rarity tiers.
//
// Question families, every one with more than 10 accepted answers:
//   - players who played for two of ~90 big clubs                       ("…for both X and Y.")
//   - internationals of a national team who played for a club            ("…a Brazil international who has played for X.")
//   - head coaches of a club or national team (caretakers included)
//   - winners of a football award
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
const TARGET = Number(process.env.UNLIMITED_TARGET ?? 1000);
const MIN_ANSWERS = 11; // "more than 10"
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
    if (res?.ok) return ((await res.json()) as { results: { bindings: Row[] } }).results.bindings;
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
  for (const club of Object.keys(CLUBS)) {
    const rows = await cached(`club-${club}`, () => sparql(
      `SELECT ?p ?sl ?t WHERE { ?p wdt:P54 wd:${club} ; wdt:P106 wd:Q937857 ; wikibase:sitelinks ?sl ; wdt:P54 ?t . }`,
    ));
    for (const r of rows) {
      const p = qid(r.p?.value), t = qid(r.t?.value);
      fame.set(p, Number(r.sl?.value ?? 0));
      if (!teams.has(t)) continue;
      (teamsOf.get(p) ?? teamsOf.set(p, new Set()).get(p)!).add(t);
    }
    if (++n % 10 === 0) console.error(`clubs ${n}/${Object.keys(CLUBS).length}`);
  }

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
    candidates.push({ id: `ul-intl-${nt}-${c}`, category: "players", family: "international", people, fame: 0,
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
    `SELECT ?a ?aLabel ?x ?sl WHERE { { SELECT ?a WHERE { ?y wdt:P166 ?a ; wdt:P106 wd:Q937857 . ?a wdt:P641 wd:Q2736 . } GROUP BY ?a HAVING(COUNT(DISTINCT ?y) > 10) } ?x wdt:P166 ?a ; wdt:P106 wd:Q937857 ; wikibase:sitelinks ?sl . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`,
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

  // 2. Keep lists of a fair size, measure how famous each question's answers are, and choose the best ones.
  const sized = candidates.filter((c) => c.people.length >= MIN_ANSWERS && c.people.length <= MAX_ANSWERS);
  for (const c of sized) {
    const top = c.people.map((p) => fame.get(p) ?? 0).sort((a, b) => b - a).slice(0, 5);
    c.fame = top.reduce((s, x) => s + x, 0) / top.length; // a question is as appealing as its best-known answers
  }
  console.error(`${candidates.length} candidate questions, ${sized.length} with ${MIN_ANSWERS}–${MAX_ANSWERS} answers`);

  // Names and aliases for everyone who could be an answer.
  const people = [...new Set(sized.flatMap((c) => c.people))];
  const ents = await entities(people);

  const existing = [...COMPILED.values()].map((q) => ({ id: q.id, keys: new Set(q.answers.map((a) => a.key)) }));
  const overlaps = (keys: Set<string>) => existing.find((e) => {
    let shared = 0;
    for (const k of keys) if (e.keys.has(k)) shared++;
    return shared / Math.min(keys.size, e.keys.size) >= 0.6;
  })?.id ?? null;

  // Mix the families: no family takes more than its share until the others run out.
  const SHARE: Record<string, number> = { both: 0.42, international: 0.42, coach: 0.11, award: 0.05 };
  const chosen: { c: Candidate; answers: string[]; keys: string[] }[] = [];
  const perFamily: Record<string, number> = {};
  const ordered = [...sized].sort((a, b) => b.fame - a.fame);
  for (const pass of [0, 1]) {
    for (const c of ordered) {
      if (chosen.length >= TARGET) break;
      if (chosen.some((x) => x.c.id === c.id)) continue;
      if (pass === 0 && (perFamily[c.family] ?? 0) >= SHARE[c.family] * TARGET) continue;
      const built = answersFor(c, ents, fame);
      if (built.answers.length < MIN_ANSWERS) continue;
      const dup = overlaps(new Set(built.keys));
      if (dup) continue;
      chosen.push({ c, ...built });
      perFamily[c.family] = (perFamily[c.family] ?? 0) + 1;
    }
  }
  console.error(`chosen ${chosen.length}:`, perFamily);

  // 3. Wikipedia readership for every answer (fixed tiers), cached per title.
  const titles = [...new Set(chosen.flatMap((x) => x.c.people.map((p) => ents[p]?.enwiki).filter((t): t is string => !!t)))];
  const viewsFile = path.join(CACHE, "views.json");
  let views: Record<string, number> = {};
  try { views = JSON.parse(await fs.readFile(viewsFile, "utf8")); } catch { /* first run */ }
  const missing = titles.filter((t) => !(t in views));
  console.error(`readership: ${titles.length} articles, ${missing.length} to fetch`);
  for (let i = 0; i < missing.length; i += 400) {
    const got = await viewsFor(missing.slice(i, i + 400), 14);
    for (const t of missing.slice(i, i + 400)) views[t] = got.get(t) ?? 0;
    await fs.writeFile(viewsFile, JSON.stringify(views));
    console.error(`  views ${Math.min(i + 400, missing.length)}/${missing.length}`);
  }

  const out: Built[] = chosen.map(({ c, answers }) => {
    const v: Record<string, number> = {};
    for (const p of c.people) {
      const e = ents[p];
      if (!e?.enwiki || !views[e.enwiki]) continue;
      v[normalize(cleanName(e.label))] = views[e.enwiki];
    }
    const n = answers.length;
    return { id: c.id, category: c.category, difficulty: n >= 40 ? 1 : n >= 15 ? 2 : 3, text: c.text, answers, views: v };
  });
  // Sanity: everything compiles and matches its own answers.
  for (const q of out) compile({ ...q, category: q.category as never });
  await fs.writeFile(OUT, JSON.stringify(out) + "\n");
  const answers = out.reduce((s, q) => s + q.answers.length, 0);
  console.error(`wrote ${path.relative(process.cwd(), OUT)}: ${out.length} questions, ${answers} accepted answers`);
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
