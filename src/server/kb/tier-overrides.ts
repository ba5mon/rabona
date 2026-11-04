import type { RarityId } from "@/lib/shared";

/**
 * Editorial corrections to the computed tiers (see tiers.ts): question id → normalized answer key → tier.
 * Used where Wikipedia readership misjudges how readily a fan would think of an answer *for this question*
 * (e.g. a recent star read about for other reasons, or a legend whose page is quiet but whose name is famous).
 * Admins can make further corrections at /admin/questions; those are stored in the database.
 */
export const TIER_OVERRIDES: Record<string, Record<string, RarityId>> = {};
