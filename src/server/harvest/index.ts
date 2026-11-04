import "server-only";
import { normalize } from "../kb/normalize";
import { syncGenerated } from "../kb/generated";
import { COMPILED, compile } from "../kb/matcher";
import type { Category, RarityId } from "@/lib/shared";
import { GameError } from "../service";
import { mutate, read, type GeneratedQuestionRec } from "../store";
import { viewsFor } from "../kb/pageviews";
import { allCandidates, difficultyFor, fetchAnswers, type Fetched } from "./wikidata";

/** How often an approved question is re-checked against Wikidata for new answers (e.g. a new winner). */
const REFRESH_AFTER_MS = 30 * 86_400_000;

export interface HarvestReport {
  created: string[];
  updated: string[]; // approved questions whose answers changed: waiting for review
  unchanged: number;
  skipped: { id: string; reason: string }[];
  failed: { id: string; error: string }[];
}

const display = (answer: string) => answer.split("|")[0];

/** Templates whose Wikidata answer lists are complete enough to go live without review. */
const AUTO_APPROVE = new Set(["both-clubs", "club-champions", "national-champions"]);

/**
 * Familiarity data for a fetched answer list: yearly English Wikipedia views per answer (normalized key), so
 * harvested questions get fixed tiers from readership like the hand-written bank (kb/tiers.ts). Answers
 * without an article, or whose views can't be fetched, fall back to their place in the list.
 */
async function measure(f: Fetched): Promise<Record<string, number>> {
  const views = await viewsFor(Object.values(f.titles));
  const out: Record<string, number> = {};
  for (const [key, title] of Object.entries(f.titles)) {
    const v = views.get(title);
    if (v) out[key] = v;
  }
  return out;
}

/**
 * Does this answer list mostly repeat a question already in the bank? (e.g. a Ballon d'Or list when a
 * hand-written Ballon d'Or question exists.) Compares accepted answer keys: ≥ 60% overlap with either side.
 */
function duplicateOf(answers: string[], skipId: string): string | null {
  const mine = new Set(answers.map((a) => normalize(display(a))));
  if (!mine.size) return null;
  for (const q of COMPILED.values()) {
    if (q.id === skipId) continue;
    const theirs = new Set(q.answers.map((a) => a.key));
    let shared = 0;
    for (const k of mine) if (theirs.has(k)) shared++;
    if (shared / Math.min(mine.size, theirs.size) >= 0.6) return q.id;
  }
  return null;
}

/**
 * One harvest run: fetch up to `limitNew` questions never seen before, and re-check up to `limitRefresh`
 * approved ones that are due. New questions and changed answers wait for review; nothing reaches players
 * until an admin approves it. Keep the limits small: Wikidata is queried politely, one request at a time.
 */
export async function runHarvest({ limitNew = 6, limitRefresh = 6 } = {}): Promise<HarvestReport> {
  const report: HarvestReport = { created: [], updated: [], unchanged: 0, skipped: [], failed: [] };
  await syncGenerated(); // duplicate checks compare against approved generated questions too
  const existing = await read((db) => ({ ...db.generatedQuestions }));
  const candidates = allCandidates();
  const fresh = candidates.filter((c) => !existing[c.id] && !COMPILED.has(c.id)).slice(0, limitNew);
  // Approved questions are re-checked monthly, and straight away if they were harvested before readership was
  // measured (no familiarity data yet).
  const due = candidates
    .filter((c) => existing[c.id]?.status === "approved" && (!existing[c.id].familiarity || Date.now() - existing[c.id].fetchedAt > REFRESH_AFTER_MS))
    .slice(0, limitRefresh);

  for (const c of [...fresh, ...due]) {
    try {
      const fetched = await fetchAnswers(c);
      const { answers, count } = fetched;
      const prev = existing[c.id];
      if (!prev) {
        // Out of range: remember it as rejected so later runs move on to other candidates.
        const dup = duplicateOf(answers, c.id);
        const reason =
          count < c.min ? `only ${count} answers (min ${c.min})`
          : count > c.max ? `${count} answers (max ${c.max})`
          : dup ? `duplicate of ${dup}`
          : null;
        await mutate((db) => {
          db.generatedQuestions[c.id] = {
            id: c.id, template: c.template, params: c.params, category: c.category, difficulty: difficultyFor(count),
            // Questions that pass the checks are approved straight away (the daily game needs a steady supply) when
            // their template's Wikidata lists are reliable; award winners and head coaches are often incomplete there
            // (a correct answer would be rejected), so those still wait for review. Admins can reject any.
            text: c.text, answers, status: reason ? "rejected" : AUTO_APPROVE.has(c.template) ? "approved" : "pending", fetchedAt: Date.now(),
            reviewedAt: reason || AUTO_APPROVE.has(c.template) ? Date.now() : null,
            reviewedBy: reason ? `auto: ${reason}` : AUTO_APPROVE.has(c.template) ? "auto: passed checks" : null, pendingUpdate: null,
          };
        });
        if (!reason) {
          // Readership only for questions that will be reviewed: it takes a request per answer.
          const familiarity = await measure(fetched);
          await mutate((db) => { if (db.generatedQuestions[c.id]) db.generatedQuestions[c.id].familiarity = familiarity; });
        }
        if (reason) report.skipped.push({ id: c.id, reason });
        else report.created.push(c.id);
        continue;
      }
      // Refresh: compare by normalized canonical name.
      const before = new Map(prev.answers.map((a) => [normalize(display(a)), display(a)]));
      const after = new Map(answers.map((a) => [normalize(display(a)), display(a)]));
      const added = [...after].filter(([k]) => !before.has(k)).map(([, v]) => v);
      const removed = [...before].filter(([k]) => !after.has(k)).map(([, v]) => v);
      const familiarity = await measure(fetched);
      await mutate((db) => {
        const q = db.generatedQuestions[c.id];
        if (!q) return;
        q.fetchedAt = Date.now();
        // Fresh readership applies to the live answers at once (tiers only affect answers given from now on);
        // new answers' figures wait in the pending update with them.
        q.familiarity = { ...(q.familiarity ?? {}), ...familiarity };
        // Wikidata changes (a new winner, a new transfer) are applied straight away for reliable templates.
        if ((added.length || removed.length) && AUTO_APPROVE.has(c.template)) {
          q.answers = answers;
          q.difficulty = difficultyFor(answers.length);
          q.reviewedAt = Date.now();
          q.reviewedBy = `auto: +${added.length} −${removed.length} answers`;
        }
        q.pendingUpdate = (added.length || removed.length) && !AUTO_APPROVE.has(c.template) ? { answers, added, removed, fetchedAt: Date.now(), familiarity } : null;
      });
      if (added.length || removed.length) report.updated.push(c.id);
      else report.unchanged++;
    } catch (e) {
      report.failed.push({ id: c.id, error: (e as Error).message });
    }
  }
  return report;
}

export type ReviewAction = "approve" | "reject" | "approve-update" | "reject-update";

/** Approve or reject a generated question (or its pending answer update). Admin-only; callers check. */
export async function reviewQuestion(
  id: string,
  action: ReviewAction,
  by: string,
  edits?: { text?: unknown; difficulty?: unknown },
): Promise<GeneratedQuestionRec> {
  return mutate((db) => {
    const q = db.generatedQuestions[id];
    if (!q) throw new GameError(404, "Question not found.");
    const text = typeof edits?.text === "string" ? edits.text.trim().slice(0, 200) : null;
    if (text && text.length >= 10) q.text = text;
    if (edits?.difficulty === 1 || edits?.difficulty === 2 || edits?.difficulty === 3) q.difficulty = edits.difficulty;
    if (action === "approve" || action === "reject") {
      // Once a question has been played, it stays in the bank: rejecting it later would break past days' scores.
      if (action === "reject" && q.status === "approved" && Object.values(db.challenges).some((ch) => ch.questionIds.includes(id))) {
        throw new GameError(409, "This question has already been scheduled, so it can't be removed. Edit its text instead.");
      }
      q.status = action === "approve" ? "approved" : "rejected";
    } else {
      if (!q.pendingUpdate) throw new GameError(409, "No pending update for this question.");
      if (action === "approve-update") {
        q.answers = q.pendingUpdate.answers;
        q.difficulty = difficultyFor(q.answers.length);
        if (q.pendingUpdate.familiarity) q.familiarity = q.pendingUpdate.familiarity;
      }
      q.pendingUpdate = null;
    }
    q.reviewedAt = Date.now();
    q.reviewedBy = by;
    return q;
  });
}

export type ListedQuestion = GeneratedQuestionRec & { tiers: RarityId[]; measured: number };

/** Generated questions for review, each with the fixed tier its answers would get (in list order). */
export async function listGenerated(): Promise<ListedQuestion[]> {
  const qs = await read((db) =>
    Object.values(db.generatedQuestions).sort((a, b) =>
      // Needs-review first, then newest.
      Number(!(a.status === "pending" || a.pendingUpdate)) - Number(!(b.status === "pending" || b.pendingUpdate)) || b.fetchedAt - a.fetchedAt,
    ),
  );
  return qs.map((q) => {
    const compiled = compile({ id: q.id, category: q.category as Category, difficulty: q.difficulty, text: q.text, answers: q.answers, views: q.familiarity });
    return { ...q, tiers: compiled.answers.map((a) => a.tier), measured: compiled.answers.filter((a) => a.views !== null).length };
  });
}
