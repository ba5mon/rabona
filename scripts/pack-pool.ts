/**
 * Builds src/server/pack-pool.json, the players a pack can give (src/server/pack.ts): every footballer in the
 * question bank's familiarity data (src/server/kb/familiarity.json), rated 60–99 by how much they're read about
 * on Wikipedia (log scale; the most-read get 99). Run again after familiarity.json changes:
 *   npx tsx scripts/pack-pool.ts
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "..");
type Entry = { title?: string; description?: string; views?: number };
const fam = JSON.parse(readFileSync(join(ROOT, "src/server/kb/familiarity.json"), "utf8")) as Record<string, Record<string, Entry>>;

const PLAYER = /\b(footballer|football player|soccer player)\b/i;
const NOT_SOCCER = /\b(American football|Australian rules|Gaelic|rugby|Canadian football)\b/i;
const best = new Map<string, number>();
for (const answers of Object.values(fam)) for (const e of Object.values(answers)) {
  if (!e?.title || !e.views || !PLAYER.test(e.description ?? "") || NOT_SOCCER.test(e.description ?? "")) continue;
  best.set(e.title, Math.max(best.get(e.title) ?? 0, e.views));
}
const list = [...best].sort((a, b) => b[1] - a[1]);
const views = list.map(([, v]) => v);
const hi = Math.log(views[Math.min(1, views.length - 1)]), lo = Math.log(views[Math.floor(views.length * .97)]);
const name = (title: string) => title.replace(/\s*\([^)]*\)\s*$/, "").trim();
const seen = new Set<string>();
const pool = list.flatMap(([title, v]) => {
  const n = name(title);
  if (seen.has(n)) return [];
  seen.add(n);
  const r = Math.round(60 + 39 * Math.min(1, Math.max(0, (Math.log(v) - lo) / (hi - lo))));
  return [{ n, r }];
});
writeFileSync(join(ROOT, "src/server/pack-pool.json"), JSON.stringify(pool) + "\n");
const tiers = [90, 80, 70, 0].map((min, i, a) => pool.filter((p) => p.r >= min && (i === 0 || p.r < a[i - 1])).length);
console.log(`${pool.length} players · icon ${tiers[0]} · gold ${tiers[1]} · silver ${tiers[2]} · bronze ${tiers[3]}`);
console.log(pool.slice(0, 12).map((p) => `${p.n} ${p.r}`).join(", "));
