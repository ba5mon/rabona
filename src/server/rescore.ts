import "server-only";
import { getQuestion } from "./kb/bank";
import { matchAnswer } from "./kb/matcher";
import { scoreFixed } from "./scoring";
import { mutate, touchPlayDays } from "./store";

/**
 * Give answers already given to a daily question the tier they have now (owner's choice, 14 Nov 2026: tiers are
 * corrected both ways, so the tables show every answer at its proper tier). `only` picks which answers, by the key
 * they were saved under. An answer saved under a name that is now another spelling of an answer ("Pep" → Pep
 * Guardiola, an added "UAE" → United Arab Emirates) moves to that answer and takes its tier. Clears the tables' cache.
 * Returns how many answers changed.
 */
export async function rescoreQuestion(id: string, only?: (savedKey: string) => boolean): Promise<number> {
  const q = getQuestion(id);
  if (!q) return 0;
  const keys = new Set(q.answers.map((a) => a.key));
  const n = await mutate((db) => {
    let changed = 0;
    const days: string[] = [];
    for (const [d, ch] of Object.entries(db.challenges)) {
      const index = ch.questionIds.indexOf(id);
      if (index < 0) continue;
      let any = false;
      for (const play of Object.values(db.plays[d] ?? {})) {
        const a = play.answers[index];
        if (!a?.key || (only && !only(a.key))) continue;
        let key = a.key, display = a.display;
        if (!keys.has(key)) {
          const m = (a.raw ? matchAnswer(q, a.raw, { typos: false }) : null) ?? (a.display ? matchAnswer(q, a.display, { typos: false }) : null);
          if (!m) continue;   // can't tell which answer it is now: left as it was
          key = m.key; display = m.display;
        }
        const rarity = scoreFixed(q, key, db.tierOverrides).rarity;
        if (key === a.key && rarity === a.rarity) continue;
        a.key = key; a.display = display; a.rarity = rarity;
        changed++; any = true;
      }
      if (any) days.push(d);
    }
    touchPlayDays(days);
    return changed;
  });
  if (n) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear();
  return n;
}
