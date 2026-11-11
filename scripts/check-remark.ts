// Run: npm run check:remark — adding an answer gives players their points back: an exact, misspelt, surname-only or
// Arabic spelling of the new answer typed before it existed now scores, an unrelated answer doesn't, and the daily
// table shows the new totals at once. Uses a throwaway data file (no database).
import "./shim-next";
import { mkdtempSync } from "fs"; import { tmpdir } from "os"; import path from "path";
process.env.RABONA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "rabona-")), "db.json");

let failures = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };

async function main() {
  const { nextQuestion, submitAnswer, leaderboard } = await import("../src/server/service");
  const { questionsFor, loadChallenges } = await import("../src/server/challenges");
  const { addAnswers } = await import("../src/server/harvest");
  const { read } = await import("../src/server/store");
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const typed = ["Zzyzx Qwertyman", "Zzyzx Qwertymann", "qwertyman", "زيزكس كويرتيمان", "Somebody Else"];
  for (let p = 0; p < typed.length; p++) for (let i = 0; i < 7; i++) {
    const q = await nextQuestion(id(p)); if ("done" in q) break;
    let r = await submitAnswer(id(p), q.index, i === 0 ? typed[p] : "");
    if ("suggestion" in r) r = await submitAnswer(id(p), q.index, typed[p], false);
  }
  const date = await read((db) => Object.keys(db.plays)[0]);
  await loadChallenges([date]);
  const q0 = questionsFor(date)[0];
  const before = await leaderboard(id(0), "daily", false);
  check(before.rows.every((r) => r.score === 0), "before: nobody has points for the missing answer");
  await addAnswers(q0.id, ["Zzyzx Qwertyman"]);
  const keys = await read((db) => typed.map((_, p) => db.plays[date][id(p)].answers[0]?.key ?? null));
  typed.slice(0, 4).forEach((t, p) => check(keys[p] === "zzyzx qwertyman", `"${t}" now counts`));
  check(keys[4] === null, `"${typed[4]}" stays wrong`);
  const after = await leaderboard(id(0), "daily", false);
  check(after.rows.filter((r) => r.score > 0).length === 4, "the daily table shows the new points straight away");
  console.log(failures ? `\n${failures} failed` : "\nAll re-marking checks passed");
}
main().then(() => process.exit(failures ? 1 : 0), (e) => { console.error(e); process.exit(1); });
