import "server-only";
import type { Category } from "@/lib/shared";

export interface QuestionDef {
  id: string;
  category: Category;
  difficulty: 1 | 2 | 3;
  text: string;
  /**
   * Accepted answers, ordered roughly from most to least popular (drives the simulated baseline).
   * Format: "Canonical Name|alias|alias". Global aliases are merged in automatically.
   */
  answers: string[];
}

export const q = (
  id: string,
  category: Category,
  difficulty: 1 | 2 | 3,
  text: string,
  answers: string[],
): QuestionDef => ({ id, category, difficulty, text, answers });
