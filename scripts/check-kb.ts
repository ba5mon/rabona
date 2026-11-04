// Run: npm run check:kb — validates the question bank, aliases, matcher and daily rotation.
import { COMPILED, matchAnswer, selfCheck } from "../src/server/kb/matcher";
import { rotationFor as questionsFor, addDays, dateKey } from "../src/server/daily";
import { scoreFixed } from "../src/server/scoring";
import { normalize } from "../src/server/kb/normalize";
import { TIER_OVERRIDES } from "../src/server/kb/tier-overrides";
import { answerKind } from "../src/server/kb/kinds";
import KINDS from "./kinds.json";
import { unlimitedBank } from "../src/server/kb/unlimited-bank";
import { RARITY_TIERS } from "../src/lib/shared";

let failures = 0;
const problems = selfCheck();
problems.forEach((p) => console.log("PROBLEM", p));
failures += problems.length;

const cases: [string, string, string | null][] = [
  ["aw-ballon-dor", "CR7", "Cristiano Ronaldo"],
  // One typo in short names, but a real name is never "corrected" into a different answer.
  ["cl-ucl-winners", "ajac", "Ajax"],
  ["cl-ucl-winners", "Ajx", null],
  ["in-wc-2022-teams", "Iraq", null],
  ["in-wc-2022-teams", "Irn", null],
  ["in-wc-2022-teams", "Iram", "Iran"],
  ["pl-spain-2010", "Xavy", "Xavi"],
  ["aw-ballon-dor", "Kaka", "Kaká"],
  ["aw-ballon-dor", "Kakq", "Kaká"],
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

// Fixed tiers: every answer has one, famous answers sit low and obscure ones high, every tier is used.
const tierCount = Object.fromEntries(RARITY_TIERS.map((t) => [t.id, 0])) as Record<string, number>;
for (const q of COMPILED.values()) {
  for (const a of q.answers) {
    if (!(a.tier in tierCount)) { console.log("NO TIER", q.id, a.display); failures++; continue; }
    tierCount[a.tier]++;
  }
  if (q.answers.length >= 8 && q.answers[0].tier !== "common" && q.answers[0].tier !== "unusual") {
    console.log(`TIER? ${q.id}: first-listed answer "${q.answers[0].display}" is ${q.answers[0].tier}`);
  }
}
// Every editorial correction must name a real answer of a real question.
for (const [qid, fixes] of Object.entries(TIER_OVERRIDES)) {
  const q = COMPILED.get(qid);
  if (!q) { console.log("TIER OVERRIDE for unknown question", qid); failures++; continue; }
  for (const name of Object.keys(fixes)) {
    if (!q.answers.some((a) => a.key === normalize(name))) { console.log("TIER OVERRIDE for unknown answer", qid, name); failures++; }
  }
}
// What each question asks for (person, club, country…) decides which Wikipedia articles the familiarity script
// looks for. A rewording must not change it; a new question needs its kind added to scripts/kinds.json.
for (const q of COMPILED.values()) {
  const want = (KINDS as Record<string, string>)[q.id];
  const got = answerKind(q.text);
  if (q.id.startsWith("wd-")) continue; // harvested: measured through Wikidata, not by kind
  if (!want) { console.log(`KIND? ${q.id} is "${got}": add it to scripts/kinds.json if right`); failures++; }
  else if (want !== got) { console.log(`KIND CHANGED ${q.id}: ${want} → ${got} ("${q.text}")`); failures++; }
}
for (const [t, n] of Object.entries(tierCount)) if (!n) { console.log("UNUSED TIER", t); failures++; }
console.log("Tiers:", Object.entries(tierCount).map(([t, n]) => `${t} ${n}`).join(" · "));
const wc = COMPILED.get("in-wc-winners")!;
const brazil = scoreFixed(wc, "brazil"), uruguay = scoreFixed(wc, "uruguay");
console.log("Brazil ->", brazil.rarity, "| Uruguay ->", uruguay.rarity);
if (brazil.points > uruguay.points) { console.log("Brazil should not outscore Uruguay"); failures++; }

// Unlimited-only bank: more than 10 answers each, ids distinct from the daily bank, every answer matches itself.
const ub = unlimitedBank();
let ubAnswers = 0;
for (const q of ub.values()) {
  ubAnswers += q.answers.length;
  if (COMPILED.has(q.id)) { console.log("UNLIMITED id clashes with the daily bank:", q.id); failures++; }
  if (q.answers.length <= 10) { console.log("UNLIMITED too few answers:", q.id, q.answers.length); failures++; }
  for (const a of q.answers) {
    const m = matchAnswer(q, a.display);
    if (m?.key !== a.key) { console.log("UNLIMITED self-match failed:", q.id, a.display, "→", m?.display ?? null); failures++; break; }
  }
}
console.log(`Unlimited-only bank: ${ub.size} questions, ${ubAnswers} accepted answers`);
console.log(`\n${COMPILED.size} questions, ${[...COMPILED.values()].reduce((s, q) => s + q.answers.length, 0)} accepted answers`);
console.log("Today:", questionsFor(today).map((q) => `[${q.category}] ${q.text}`).join("\n       "));
console.log(failures ? `\n${failures} failure(s)` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
