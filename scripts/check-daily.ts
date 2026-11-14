// Run: npm run check:daily — proves every player gets the same daily questions and the schedule
// rolls over correctly at 00:00 UTC. Uses a throwaway data file and a mocked clock.
import "./shim-next";
process.env.RABONA_OFFLINE = "1"; // no Wikipedia calls from the checks
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";

process.env.RABONA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "rabona-")), "db.json");
let now = Date.parse("2026-11-01T23:59:00Z");
Date.now = () => now;

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failures++;
};

async function main() {
  const { nextQuestion, submitAnswer, dailyInfo } = await import("../src/server/service");
  const { loadChallenges, questionsFor, GENERATOR_VERSION } = await import("../src/server/challenges");
  const { rotationFor } = await import("../src/server/daily");
  const { mutate, read } = await import("../src/server/store");
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  async function playAll(pid: string, stopAfter = 7): Promise<string[]> {
    const texts: string[] = [];
    for (let i = 0; i < stopAfter; i++) {
      const q = await nextQuestion(pid);
      if ("done" in q) break;
      texts.push(q.text);
      let r = await submitAnswer(pid, q.index, "Brazil");
      if ("suggestion" in r) r = await submitAnswer(pid, q.index, "", false); // "Did you mean …?": no
      if ("suggestion" in r || r.done) break;
    }
    return texts;
  }

  // 1. Many players, same day: identical questions, same order.
  const sets = await Promise.all(Array.from({ length: 25 }, (_, i) => playAll(id(i + 1))));
  check(sets.every((s) => s.length === 7 && s.join("|") === sets[0].join("|")), "25 players on 2026-11-01 all got the same 7 questions in the same order");

  // 2. Schedule is saved and rolls ahead.
  const saved = await read((db) => Object.keys(db.challenges).sort());
  check(["2026-11-01", "2026-11-02", "2026-11-03"].every((d) => saved.includes(d)), `schedule saved for today + 2 days ahead (${saved.join(", ")})`);

  // 3. The saved schedule wins over the rotation (e.g. after the question bank is edited).
  const custom = rotationFor("2026-11-20").map((q) => q.id);
  await mutate((db) => { db.challenges["2026-11-03"] = { number: 307, questionIds: custom, createdAt: now, generator: GENERATOR_VERSION }; });
  (globalThis as { __rabonaChallengesV2?: Map<string, string[]> }).__rabonaChallengesV2?.delete("2026-11-03");
  await loadChallenges(["2026-11-03"]);
  check(questionsFor("2026-11-03").map((q) => q.id).join() === custom.join(), "a day's saved questions are served even if the rotation would now pick different ones");

  // 4. Midnight: a game started at 23:59 stays on its own questions after the reset.
  const late = id(900);
  const q1 = await nextQuestion(late);
  if (!("done" in q1)) await submitAnswer(late, q1.index, "Brazil");
  now = Date.parse("2026-11-02T00:00:20Z");
  const lateRest = await playAll(late);
  check(lateRest.join("|") === sets[0].slice(1).join("|"), "game started at 23:59 UTC finishes on the same day's questions after midnight");
  const info = await dailyInfo(late);
  check(info.date === "2026-11-02" && info.status === "not_started", "…and then that player is offered the new day's challenge");

  // 5. New day: everyone gets the new set, which differs from yesterday's.
  const day2 = await Promise.all([id(1), id(2), id(950)].map((p) => playAll(p)));
  check(day2.every((s) => s.join("|") === day2[0].join("|")), "on 2026-11-02 every player (old and new) got the same questions");
  check(day2[0].join("|") !== sets[0].join("|"), "the 2026-11-02 questions are different from 2026-11-01's");

  // 6. A game abandoned before midnight doesn't hold the player on yesterday forever.
  const stale = id(901);
  now = Date.parse("2026-11-02T23:58:00Z");
  await nextQuestion(stale);
  now = Date.parse("2026-11-03T00:30:00Z");
  const staleInfo = await dailyInfo(stale);
  check(staleInfo.date === "2026-11-03", "more than 10 minutes after the reset, an unfinished old game is left behind");

  // 7. Long run: the schedule rolls forward on its own, never repeats a question while never-used ones remain,
  //    and mixes categories and kinds of question.
  const { unusedDailyIds, FINAL_LAP_FROM } = await import("../src/server/challenges");
  const { QUESTION_BANK } = await import("../src/server/kb/questions");
  const hand = new Set(QUESTION_BANK.map((q) => q.id));
  const { familyOf } = await import("../src/server/kb/bank");
  const start = FINAL_LAP_FROM; // hand-written questions used before it get one final turn, so start there
  const unused = await read((db) => unusedDailyIds(db.challenges).length);
  const days: string[] = [];
  for (let i = 0; i < 120; i++) {
    const d = new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    now = Date.parse(`${d}T12:00:00Z`);
    await loadChallenges([d]);
    days.push(d);
  }
  const ids = days.map((d) => questionsFor(d).map((q) => q.id));
  check(ids.every((d) => new Set(d).size === 7), "120 days scheduled automatically, 7 distinct questions each");
  // A few leftovers can't make a varied day, so allow two days' worth at the end of the pool.
  const fresh = Math.max(0, Math.min(days.length, Math.floor(unused / 7) - 2));
  const firstRepeat = ids.findIndex((day, i) => day.some((q) => ids.slice(0, i).some((prev) => prev.includes(q))));
  check(firstRepeat === -1 || firstRepeat >= fresh, `no question repeats while never-used ones remain (${unused} never used: ${fresh} fresh days; first repeat on day ${firstRepeat === -1 ? "none" : firstRepeat + 1})`);
  const freshDays = days.slice(0, fresh);
  const minCats = Math.min(...freshDays.map((d) => new Set(questionsFor(d).map((q) => q.category)).size));
  check(!freshDays.length || minCats >= 2, `every fresh day mixes at least 2 categories (lowest: ${minCats})`);
  const maxKind = Math.max(...freshDays.map((d) => {
    const n = new Map<string, number>();
    for (const q of questionsFor(d)) n.set(familyOf(q.id, q.category), (n.get(familyOf(q.id, q.category)) ?? 0) + 1);
    return Math.max(...n.values());
  }));
  if (process.env.DEBUG_DAYS) for (const d of freshDays) {
    const qs = questionsFor(d), n = new Map<string, number>();
    for (const q of qs) n.set(familyOf(q.id, q.category), (n.get(familyOf(q.id, q.category)) ?? 0) + 1);
    if (Math.max(...n.values()) > 4) console.log("DAY", d, qs.map((q) => `${q.id}[${q.category}]`).join(" "));
  }
  const maxHand = Math.max(...ids.map((d) => d.filter((q) => hand.has(q)).length));
  const handUsed = new Set(ids.flat().filter((q) => hand.has(q))).size;
  check(maxHand <= 1, `hand-written questions' final lap: at most one a day (most: ${maxHand}; ${handUsed} of ${hand.size} used in 120 days)`);
  check(!freshDays.length || maxKind <= 4, `no more than 4 questions of one kind on a fresh day (most: ${maxKind})`);

  console.log(failures ? `\n${failures} failure(s)` : "\nAll daily checks passed");
  process.exit(failures ? 1 : 0);
}
main();
