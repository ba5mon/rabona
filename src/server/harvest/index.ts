import "server-only";
import { normalize } from "../kb/normalize";
import { syncGenerated } from "../kb/generated";
import { COMPILED, compile, matchAnswer, suggestAnswer } from "../kb/matcher";
import { getQuestion } from "../kb/bank";
import { measureAdded } from "../kb/added-views";
import { scoreFixed } from "../scoring";
import type { Category, RarityId } from "@/lib/shared";
import { GameError } from "../service";
import { mutate, read, touchPlayDays, type GeneratedQuestionRec } from "../store";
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

/**
 * Replace an approved question's accepted answers (one per line, "Canonical|alias|alias"), then re-mark every
 * answer already given to it on a daily game: an answer that was marked wrong but is accepted now gets its goal
 * and points. Nothing is ever taken away (a correct answer stays correct). Returns how many were re-marked.
 */
export async function editAnswers(id: string, lines: unknown, by: string): Promise<{ question: GeneratedQuestionRec; remarked: number }> {
  if (!Array.isArray(lines)) throw new GameError(400, "Send the answers as a list.");
  const answers = [...new Set(lines.map((l) => String(l ?? "").trim().slice(0, 200)).filter(Boolean))];
  if (answers.length < 1) throw new GameError(400, "A question needs at least one accepted answer.");
  const question = await mutate((db) => {
    const q = db.generatedQuestions[id];
    if (!q) throw new GameError(404, "Question not found.");
    if (q.status !== "approved") throw new GameError(409, "Approve the question first.");
    q.answers = answers;
    q.difficulty = difficultyFor(answers.length);
    q.pendingUpdate = null;
    q.reviewedAt = Date.now();
    q.reviewedBy = `${by} (edited answers)`;
    return q;
  });
  await syncGenerated(); // recompile with the new answers before re-marking
  return { question, remarked: await remarkAnswers(id) };
}

/**
 * Re-mark wrong answers given to question `id` on daily games, against its current accepted answers (in any of the
 * players' languages, matcher.ts). `added`: the answers just added. A close misspelling of one of those counts too:
 * when the player typed it the answer didn't exist yet, so the game couldn't ask "Did you mean …?". Close spellings of
 * answers that were already there don't, since the player was asked then. Clears the tables' cache, so the new
 * points show at once.
 */
export async function remarkAnswers(id: string, added: string[] = []): Promise<number> {
  const q = getQuestion(id);
  if (!q) return 0;
  const newKeys = new Set(added.map((l) => normalize(l.split("|")[0])));
  const fixedCount = await mutate((db) => {
    let fixed = 0;
    const days: string[] = [];
    for (const [d, ch] of Object.entries(db.challenges)) {
      const index = ch.questionIds.indexOf(id);
      if (index < 0) continue;
      for (const play of Object.values(db.plays[d] ?? {})) {
        const a = play.answers[index];
        if (!a || a.key || a.timedOut || !a.raw) continue;
        let m = matchAnswer(q, a.raw, { typos: false }); // close spellings of older answers were offered as "Did you mean"
        if (!m && newKeys.size) { const s = suggestAnswer(q, a.raw); if (s && newKeys.has(s.key)) m = s; }
        if (!m) continue;
        a.key = m.key;
        a.display = m.display;
        a.rarity = scoreFixed(q, m.key, db.tierOverrides).rarity;
        fixed++;
      }
      days.push(d);
    }
    touchPlayDays(days);
    if (fixed) console.log(`[rabona] re-marked ${fixed} answers to ${id} after an answer edit`);
    return fixed;
  });
  if (fixedCount) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear(); // the tables, at once
  return fixedCount;
}

/**
 * Add accepted answers to any question (hand-written, daily reserve, Unlimited or harvested), stored in the
 * database since the banks are files, then re-mark answers already given to it. Returns how many were re-marked.
 */
export async function addAnswers(id: string, lines: unknown): Promise<{ added: number; remarked: number }> {
  if (!Array.isArray(lines)) throw new GameError(400, "Send the answers as a list.");
  if (!getQuestion(id)) throw new GameError(404, "Question not found.");
  const added = [...new Set(lines.map((l) => String(l ?? "").trim().slice(0, 200)).filter(Boolean))];
  if (!added.length) throw new GameError(400, "Type at least one answer.");
  const had = new Set(getQuestion(id)!.answers.map((a) => a.key));   // answers already there before this addition
  await mutate((db) => {
    const now = db.extraAnswers[id] ?? [];
    db.extraAnswers[id] = [...now, ...added.filter((a) => !now.includes(a))];
  });
  await syncGenerated();
  // the new answers' tiers from their Wikipedia readership, before anyone is re-marked with them
  await measureAdded(id).catch((e) => console.error(`[rabona] couldn't measure the added answers to ${id}:`, (e as Error).message));
  return { added: added.length, remarked: await remarkAnswers(id, added.filter((l) => !had.has(normalize(l.split("|")[0])))) };
}
