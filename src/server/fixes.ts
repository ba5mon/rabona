import "server-only";
import { editAnswers, remarkAnswers } from "./harvest";
import { isReserve, isUnlimitedOnly } from "./kb/bank";
import { QUESTION_BANK } from "./kb/questions";
import { mutate, read } from "./store";

/**
 * One-time corrections to live data, each run once per database (db.fixes) on the first request after the
 * deploy that adds it. Keep old entries: a database restored from a backup gets them again.
 */
const FIXES: { id: string; run: () => Promise<void> }[] = [
  {
    // 5 Nov 2026: the harvested Golden Shoe question had Wikidata's incomplete list (no Kevin Phillips, but
    // Klose, Thomas Müller and Miedema, who never won it). Give it the full list of winners and re-mark: every
    // player who named a real winner gets their goal and points.
    id: "2026-11-05-golden-shoe",
    run: async () => {
      const approved = await read((db) => db.generatedQuestions["wd-award-Q233454"]?.status === "approved");
      const winners = QUESTION_BANK.find((q) => q.id === "aw-golden-shoe")?.answers;
      if (!approved || !winners) return;
      const { remarked } = await editAnswers("wd-award-Q233454", winners, "auto: Golden Shoe fix");
      console.log(`[rabona] Golden Shoe fix: ${remarked} answers re-marked correct`);
    },
  },
  {
    // 5 Nov 2026: the Wikidata-built questions only knew each player's current club (Wikidata ranks it
    // "preferred", which hid the others), so Lewandowski, Vidal, Coutinho and many more were missing from
    // "played for both" and "international at" lists. The banks are rebuilt with every club; re-mark the
    // daily answers already given to those questions so everyone who named a right player gets their points.
    id: "2026-11-05-all-clubs",
    run: async () => {
      const ids = await read((db) => [...new Set(Object.values(db.challenges).flatMap((c) => c.questionIds))]);
      let total = 0;
      for (const id of ids.filter((i) => isReserve(i) || isUnlimitedOnly(i))) total += await remarkAnswers(id);
      console.log(`[rabona] all-clubs fix: ${total} answers re-marked correct`);
    },
  },
];

const RUN = globalThis as { __rabonaFixes?: Promise<void> };
export function applyDataFixes(): Promise<void> {
  RUN.__rabonaFixes ??= (async () => {
    const done = new Set(await read((db) => db.fixes ?? []));
    for (const f of FIXES) {
      if (done.has(f.id)) continue;
      await f.run();
      await mutate((db) => { (db.fixes ??= []).push(f.id); });
    }
  })().catch((e) => {
    RUN.__rabonaFixes = undefined; // try again on the next request
    console.error("[rabona] data fix failed:", e);
  });
  return RUN.__rabonaFixes;
}
