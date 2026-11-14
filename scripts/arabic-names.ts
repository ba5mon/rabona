/**
 * Builds src/server/kb/arabic-names.json: the Arabic name of every club, competition and award that appears in an
 * auto-built question, so Arabic questions are fully Arabic ("اذكر لاعبا لعب لكل من برشلونة وإنتر ميلان").
 * Names come from Wikidata's Arabic labels, keyed by Wikidata id (the ids are in the question ids) and by the
 * English name used in the question text. Entries already in the file are kept, so hand edits win; pass --refresh
 * to re-fetch everything. Extra ids (approved harvested questions live in the database) can be passed as
 * arguments: npx tsx scripts/arabic-names.ts Q233454 Q15804
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";

const KB = path.join(process.cwd(), "src/server/kb");
const OUT = path.join(KB, "arabic-names.json");
const refresh = process.argv.includes("--refresh");
const extra = process.argv.slice(2).filter((a) => /^Q\d+$/.test(a));

const BOTH = /^Name a player who has played for both (.+) and (.+)\.$/;
const INTL = /^Name an? (.+) international who has played for (.+)\.$/;
const GK = /^Name a goalkeeper who has played for (.+)\.$/;

/** Wikidata's Arabic label is fine for most; these read better short, the way Arabic football media write them. */
const OVERRIDES: Record<string, string> = {
  Q104761: "باير ليفركوزن", Q482764: "النصر", Q187528: "أندرلخت", Q631: "إنتر ميلان", Q1893: "بولونيا", Q2693: "بارما",
};
/** "نادي برشلونة" → "برشلونة": the question patterns already say "نادي" where Arabic needs it. */
const clean = (s: string) => s.replace(/^نادي\s+/, "").replace(/\s+\d{4}$/, "").trim();

type Out = { byQ: Record<string, string>; byName: Record<string, string> };
const prev: Out = existsSync(OUT) && !refresh ? JSON.parse(readFileSync(OUT, "utf8")) : { byQ: {}, byName: {} };

// Wikidata id → the English name the question text uses.
const names = new Map<string, string>();
for (const f of ["daily-reserve.json", "unlimited-bank.json"]) {
  for (const q of JSON.parse(readFileSync(path.join(KB, f), "utf8")) as { id: string; text: string }[]) {
    const ids = q.id.match(/Q\d+/g) ?? [];
    let m = BOTH.exec(q.text);
    const pairs: [string, string | undefined][] = m ? [[m[1], ids.at(-2)], [m[2], ids.at(-1)]]
      : (m = INTL.exec(q.text)) ? [[m[2], ids.at(-1)]] : (m = GK.exec(q.text)) ? [[m[1], ids.at(-1)]] : [];
    for (const [n, id] of pairs) if (id) names.set(id, n);
  }
}
for (const id of extra) if (!names.has(id)) names.set(id, "");

async function main() {
const todo = [...names.keys()].filter((id) => !prev.byQ[id]);
for (let i = 0; i < todo.length; i += 50) {
  const ids = todo.slice(i, i + 50).join("|");
  const r = await fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=ar|en&ids=${ids}`,
    { headers: { "User-Agent": "rabona-arabic-names/1.0" } });
  const d = (await r.json()) as { entities: Record<string, { labels?: Record<string, { value: string }> }> };
  for (const [id, e] of Object.entries(d.entities)) {
    const ar = OVERRIDES[id] ?? (e.labels?.ar ? clean(e.labels.ar.value) : "");
    if (ar) prev.byQ[id] = ar; else console.warn(`no Arabic label for ${id} (${names.get(id) || e.labels?.en?.value})`);
    if (!names.get(id) && e.labels?.en) names.set(id, e.labels.en.value);
  }
}
for (const [id, n] of names) if (n && prev.byQ[id] && !prev.byName[n]) prev.byName[n] = prev.byQ[id];

const sort = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, JSON.stringify({ byQ: sort(prev.byQ), byName: sort(prev.byName) }, null, 1) + "\n");
console.log(`${Object.keys(prev.byQ).length} ids, ${Object.keys(prev.byName).length} names → ${path.relative(process.cwd(), OUT)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
