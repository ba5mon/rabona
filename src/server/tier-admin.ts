import "server-only";
import { RARITY_TIERS, type Category, type RarityId } from "@/lib/shared";
import { syncGenerated } from "./kb/generated";
import { COMPILED } from "./kb/matcher";
import { GameError } from "./service";
import { mutate, read } from "./store";

/** Admin view of the fixed rarity tiers (/admin/tiers): see every answer's tier and correct it. */

export interface TierQuestion { id: string; text: string; category: Category; answers: number; corrected: number }
export interface TierAnswer {
  key: string;
  display: string;
  views: number | null; // yearly Wikipedia views behind the computed tier
  source: "familiarity" | "list" | "review";
  computed: RarityId; // from familiarity data, list order and tier-overrides.ts
  override: RarityId | null; // admin correction (wins over computed)
}

export async function tierQuestions(): Promise<TierQuestion[]> {
  await syncGenerated();
  const overrides = await read((db) => db.tierOverrides);
  return [...COMPILED.values()].map((q) => ({
    id: q.id, text: q.text, category: q.category, answers: q.answers.length,
    corrected: Object.keys(overrides[q.id] ?? {}).length,
  }));
}

export async function questionTiers(id: string): Promise<{ id: string; text: string; answers: TierAnswer[] }> {
  await syncGenerated();
  const q = COMPILED.get(id);
  if (!q) throw new GameError(404, "Question not found.");
  const fixes = await read((db) => db.tierOverrides[id] ?? {});
  return {
    id, text: q.text,
    answers: q.answers.map((a) => ({
      key: a.key, display: a.display, views: a.views, source: a.tierSource, computed: a.tier, override: fixes[a.key] ?? null,
    })),
  };
}

/** Set (or with `tier` null, clear) an admin correction. Only answers given from now on are affected. */
export async function setTier(id: string, key: unknown, tier: unknown) {
  await syncGenerated();
  const q = COMPILED.get(id);
  if (!q) throw new GameError(404, "Question not found.");
  if (typeof key !== "string" || !q.answers.some((a) => a.key === key)) throw new GameError(400, "Unknown answer.");
  if (tier !== null && !RARITY_TIERS.some((t) => t.id === tier)) throw new GameError(400, "Unknown tier.");
  await mutate((db) => {
    const fixes = (db.tierOverrides[id] ??= {});
    if (tier === null) delete fixes[key];
    else fixes[key] = tier as RarityId;
    if (!Object.keys(fixes).length) delete db.tierOverrides[id];
  });
  return questionTiers(id);
}
