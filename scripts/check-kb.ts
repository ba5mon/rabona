// Run: npm run check:kb — validates the question bank, aliases, matcher and daily rotation.
import { COMPILED, matchAnswer, selfCheck } from "../src/server/kb/matcher";
import { rotationFor as questionsFor, addDays, dateKey } from "../src/server/daily";
import { simulatedCounts, scoreAnswer, buildPool } from "../src/server/scoring";

let failures = 0;
const problems = selfCheck();
problems.forEach((p) => console.log("PROBLEM", p));
failures += problems.length;

const cases: [string, string, string | null][] = [
  ["aw-ballon-dor", "CR7", "Cristiano Ronaldo"],
  ["aw-ballon-dor", "messi", "Lionel Messi"],
  ["aw-ballon-dor", "Zizou", "Zinedine Zidane"],
  ["aw-ballon-dor", "  luka   MODRIC ", "Luka Modrić"],
  ["aw-ballon-dor", "Van Basten", "Marco van Basten"],
  ["aw-ballon-dor", "Ronaldinio", "Ronaldinho"],
  ["aw-ballon-dor", "Thierry Henry", null],
  ["aw-ballon-dor", "Ronaldo", "Ronaldo"],
  ["cl-ucl-winners", "Man Utd", "Manchester United"],
  ["cl-ucl-winners", "PSG", "Paris Saint-Germain"],
  ["cl-ucl-winners", "FC Bayern", "Bayern Munich"],
  ["cl-ucl-winners", "Red Star", "Red Star Belgrade"],
  ["cl-ucl-winners", "Arsenal", null],
  ["cl-ucl-winners", "Tottenham", null],
  ["in-wc-winners", "West Germany", "Germany"],
  ["in-wc-winners", "Holland", null],
  ["in-wc-hosts", "USA", "United States"],
  ["tr-rm-mu", "Chicharito", "Javier Hernández"],
  ["tr-rm-mu", "Beckham", "David Beckham"],
  ["tr-rm-mu", "Zidane", null],
  ["pl-argentina-2022", "Martinez", null],
  ["pl-argentina-2022", "Dibu", "Emiliano Martínez"],
  ["pl-gk-scored", "Rogerio Ceni", "Rogério Ceni"],
  ["mg-pl-winners", "Sir Alex Ferguson", "Alex Ferguson"],
  ["mg-england-managers", "Taylor", null],
  ["st-qatar-2022", "974", "Stadium 974"],
  ["st-wc-final-venues", "maracana", "Maracanã"],
  ["in-nicknames", "Selecao", "Seleção"],
  ["aw-wc-top-scorer", "Muller", null],
  ["aw-wc-top-scorer", "Thomas Muller", "Thomas Müller"],
  ["aw-wc-top-scorer", "", null],
];
for (const [qid, input, expected] of cases) {
  const q = COMPILED.get(qid);
  if (!q) { console.log("MISSING question", qid); failures++; continue; }
  const got = matchAnswer(q, input)?.display ?? null;
  if (got !== expected) { console.log(`FAIL ${qid} "${input}" -> ${got} (expected ${expected})`); failures++; }
}

// Daily rotation: 7 distinct questions per day; no repeats across a full cycle.
const today = dateKey();
const cycleDays = Math.floor(COMPILED.size / 7);
const seen = new Map<string, string>();
for (let i = 0; i < 400; i++) {
  const d = addDays("2026-01-01", i);
  const qs = questionsFor(d);
  if (qs.length !== 7 || new Set(qs.map((q) => q.id)).size !== 7) { console.log("BAD day", d); failures++; }
}
const startIdx = Math.floor(304 / cycleDays) * cycleDays;
for (let i = 0; i < cycleDays; i++) {
  for (const q of questionsFor(addDays("2026-01-01", startIdx + i))) {
    if (seen.has(q.id)) { console.log("REPEAT in cycle", q.id); failures++; }
    seen.set(q.id, "x");
  }
}

// Rarity sanity: popular answers score low, obscure ones high.
const q = COMPILED.get("in-wc-winners")!;
const pool = buildPool(today, 0, q, []);
const sim = simulatedCounts(today, q);
console.log("WC winners baseline:", [...sim.entries()].map(([k, v]) => `${k}:${v}`).join(" "));
console.log("Brazil ->", scoreAnswer(pool, "brazil", false).rarity, "| Uruguay ->", scoreAnswer(pool, "uruguay", false).rarity);

console.log(`\n${COMPILED.size} questions, ${[...COMPILED.values()].reduce((s, q) => s + q.answers.length, 0)} accepted answers`);
console.log("Today:", questionsFor(today).map((q) => `[${q.category}] ${q.text}`).join("\n       "));
console.log(failures ? `\n${failures} failure(s)` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
