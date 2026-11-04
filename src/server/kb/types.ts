import "server-only";
import type { Category } from "@/lib/shared";

export interface QuestionDef {
  id: string;
  category: Category;
  difficulty: 1 | 2 | 3;
  text: string;
  /**
   * Accepted answers, ordered roughly from most to least familiar (counts toward the fixed rarity tiers, see tiers.ts).
   * Format: "Canonical Name|alias|alias". Global aliases are merged in automatically.
   */
  answers: string[];
  /** Familiarity data (normalized answer key → yearly Wikipedia views) for questions not in familiarity.json. */
  views?: Record<string, number>;
}

export const q = (
  id: string,
  category: Category,
  difficulty: 1 | 2 | 3,
  text: string,
  answers: string[],
): QuestionDef => ({ id, category, difficulty, text, answers });
