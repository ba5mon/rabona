import "server-only";
import type { Category } from "@/lib/shared";
import BANK from "./unlimited-bank.json";
import { compile, type CompiledQuestion } from "./matcher";

/**
 * Unlimited-only questions (scripts/unlimited/build.ts, from Wikidata): never scheduled as daily questions,
 * so they don't change the daily rotation or spoil it. Each carries its own Wikipedia readership for fixed tiers.
 * Compiled on first use, since only Unlimited needs them.
 */
interface BankQuestion { id: string; category: string; difficulty: 1 | 2 | 3; text: string; answers: string[]; views: Record<string, number> }

let compiled: Map<string, CompiledQuestion> | null = null;

export function unlimitedBank(): Map<string, CompiledQuestion> {
  compiled ??= new Map(
    (BANK as BankQuestion[]).map((q) => [q.id, compile({ id: q.id, category: q.category as Category, difficulty: q.difficulty, text: q.text, answers: q.answers, views: q.views })]),
  );
  return compiled;
}
