import "server-only";
import type { Category } from "@/lib/shared";
import { read } from "../store";
import { COMPILED, compile } from "./matcher";
import { mergeExtras, setBankExtras, withoutRemoved } from "./bank";
import { QUESTION_BANK } from "./questions";

/**
 * Approved Wikidata questions join the same compiled bank as the hand-written ones, so the daily
 * scheduler, scoring and Unlimited mode treat them identically. Called by every entry point that reads
 * the bank (loadChallenges, Unlimited). Recompiles only questions whose answers or text changed.
 */
// Tracked per module instance, like COMPILED itself: Next.js can give each route its own copy of the bank,
// and a shared (globalThis) record would make one copy skip questions only another copy has compiled.
const versions = new Map<string, string>();

export async function syncGenerated(): Promise<void> {
  const { approved, extras, removed, views } = await read((db) => ({
    approved: Object.values(db.generatedQuestions).filter((q) => q.status === "approved"),
    extras: db.extraAnswers ?? {},
    removed: db.removedAnswers ?? {},
    views: db.extraViews ?? {},
  }));
  for (const q of approved) {
    const answers = withoutRemoved(mergeExtras(q.id, q.answers, extras[q.id]), removed[q.id]);
    const familiarity = { ...q.familiarity, ...views[q.id] };
    const version = `${q.text}\n${q.difficulty}\n${q.category}\n${answers.join("\n")}\n${JSON.stringify(familiarity)}`;
    if (versions.get(q.id) === version) continue;
    COMPILED.set(q.id, compile({
      id: q.id, category: q.category as Category, difficulty: q.difficulty, text: q.text, answers, views: familiarity,
    }));
    versions.set(q.id, version);
  }
  // Hand-written questions with admin-added answers (and back to the original when those are removed).
  for (const def of QUESTION_BANK) {
    const answers = withoutRemoved(mergeExtras(def.id, def.answers, extras[def.id]), removed[def.id]);
    const version = answers.join("\n") + (views[def.id] ? `\n${JSON.stringify(views[def.id])}` : "");
    if ((versions.get(def.id) ?? def.answers.join("\n")) === version) continue;
    COMPILED.set(def.id, compile({ ...def, answers, views: { ...def.views, ...views[def.id] } }));
    versions.set(def.id, version);
  }
  setBankExtras(extras, removed, views);
}
