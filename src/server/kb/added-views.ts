import "server-only";
import { getQuestion } from "./bank";
import { CORRECTIONS } from "./corrections";
import { syncGenerated } from "./generated";
import { normalize } from "./normalize";
import { viewsFor } from "./pageviews";
import { mutate, read } from "../store";

/**
 * Tiers for added answers. A question's own answers have their familiarity (yearly English Wikipedia views); an
 * answer added later (admin, Common misses, corrections.ts) had none, so tiers.ts put it below every listed answer:
 * almost always Legendary or One in a Million (Jorrel Hato, a Chelsea regular, came out One in a Million). This
 * measures the added answers the same way, stores the numbers in db.extraViews (question → answer key → views) and
 * recompiles, so they get the tier their fame gives them, like every other answer.
 * Titles tried: the name, "Name (footballer)" and the answer's other full names (for a one-word name only its full
 * names: "Neto" is a disambiguation page). Under 500 views a year, or nothing at all, the question's median is used:
 * a middle tier, not the rarest.
 */
export async function measureAdded(id: string): Promise<number> {
  const q = getQuestion(id);
  if (!q) return 0;
  const lines = [...(await read((db) => db.extraAnswers[id] ?? [])), ...(CORRECTIONS[id]?.add ?? [])];
  const addedKeys = new Set(lines.map((l) => normalize(l.split("|")[0])));
  const known = await read((db) => db.extraViews?.[id] ?? {});
  // added answers that stayed answers of their own (names of existing answers were merged into them) and have no numbers yet
  const todo = q.answers.filter((a) => addedKeys.has(a.key) && a.views === null && known[a.key] === undefined);
  if (!todo.length) return 0;
  const titlesOf = (display: string) => {
    const others = lines.find((l) => normalize(l.split("|")[0]) === normalize(display))?.split("|").slice(1) ?? [];
    return [display, `${display} (footballer)`, ...others.filter((o) => o.trim().split(/\s+/).length >= 2)];
  };
  // RABONA_OFFLINE (the check scripts): no Wikipedia, every added answer gets the question's middle
  const got = process.env.RABONA_OFFLINE ? new Map<string, number>() : await viewsFor(todo.flatMap((a) => titlesOf(a.display)), 2);
  const sorted = q.answers.map((a) => a.views).filter((v): v is number => v !== null && v > 0).sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const measured: Record<string, number> = {};
  for (const a of todo) {
    const [name, footballer, ...others] = titlesOf(a.display);
    // a one-word name ("Neto", "Morato") is usually someone else's page or a disambiguation: only full names count
    const tries = a.display.trim().includes(" ") ? [name, footballer, ...others] : others;
    const v = Math.max(0, ...tries.map((t) => got.get(t) ?? 0));
    // under 500 a year the article is most likely under another title: the question's middle, not the rarest tier
    measured[a.key] = v >= 500 ? v : median;
    if (!measured[a.key]) delete measured[a.key];
  }
  if (!Object.keys(measured).length) return 0;
  await mutate((db) => { db.extraViews ??= {}; db.extraViews[id] = { ...db.extraViews[id], ...measured }; });
  await syncGenerated();
  return Object.keys(measured).length;
}
