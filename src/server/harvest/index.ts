import "server-only";
import { normalize } from "../kb/normalize";
import { syncGenerated } from "../kb/generated";
import { COMPILED } from "../kb/matcher";
import { GameError } from "../service";
import { mutate, read, type GeneratedQuestionRec } from "../store";
import { allCandidates, difficultyFor, fetchAnswers } from "./wikidata";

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
  const due = candidates
    .filter((c) => existing[c.id]?.status === "approved" && Date.now() - existing[c.id].fetchedAt > REFRESH_AFTER_MS)
    .slice(0, limitRefresh);

  for (const c of [...fresh, ...due]) {
    try {
      const { answers, count } = await fetchAnswers(c);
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
            text: c.text, answers, status: reason ? "rejected" : "pending", fetchedAt: Date.now(),
            reviewedAt: reason ? Date.now() : null, reviewedBy: reason ? `auto: ${reason}` : null, pendingUpdate: null,
          };
        });
        if (reason) report.skipped.push({ id: c.id, reason });
        else report.created.push(c.id);
        continue;
      }
      // Refresh: compare by normalized canonical name.
      const before = new Map(prev.answers.map((a) => [normalize(display(a)), display(a)]));
      const after = new Map(answers.map((a) => [normalize(display(a)), display(a)]));
      const added = [...after].filter(([k]) => !before.has(k)).map(([, v]) => v);
      const removed = [...before].filter(([k]) => !after.has(k)).map(([, v]) => v);
      await mutate((db) => {
        const q = db.generatedQuestions[c.id];
        if (!q) return;
        q.fetchedAt = Date.now();
        q.pendingUpdate = added.length || removed.length ? { answers, added, removed, fetchedAt: Date.now() } : null;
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
      }
      q.pendingUpdate = null;
    }
    q.reviewedAt = Date.now();
    q.reviewedBy = by;
    return q;
  });
}

export async function listGenerated(): Promise<GeneratedQuestionRec[]> {
  return read((db) =>
    Object.values(db.generatedQuestions).sort((a, b) =>
      // Needs-review first, then newest.
      Number(!(a.status === "pending" || a.pendingUpdate)) - Number(!(b.status === "pending" || b.pendingUpdate)) || b.fetchedAt - a.fetchedAt,
    ),
  );
}
