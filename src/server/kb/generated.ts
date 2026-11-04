import "server-only";
import type { Category } from "@/lib/shared";
import { read } from "../store";
import { COMPILED, compile } from "./matcher";

/**
 * Approved Wikidata questions join the same compiled bank as the hand-written ones, so the daily
 * scheduler, scoring and Unlimited mode treat them identically. Called by every entry point that reads
 * the bank (loadChallenges, Unlimited). Recompiles only questions whose answers or text changed.
 */
// Tracked per module instance, like COMPILED itself: Next.js can give each route its own copy of the bank,
// and a shared (globalThis) record would make one copy skip questions only another copy has compiled.
const versions = new Map<string, string>();

export async function syncGenerated(): Promise<void> {
  const approved = await read((db) => Object.values(db.generatedQuestions).filter((q) => q.status === "approved"));
  for (const q of approved) {
    const version = `${q.text}\n${q.difficulty}\n${q.category}\n${q.answers.join("\n")}\n${JSON.stringify(q.familiarity ?? {})}`;
    if (versions.get(q.id) === version) continue;
    COMPILED.set(q.id, compile({
      id: q.id, category: q.category as Category, difficulty: q.difficulty, text: q.text, answers: q.answers, views: q.familiarity,
    }));
    versions.set(q.id, version);
  }
}
