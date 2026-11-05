import "server-only";
import { loadChallenges, questionsFor } from "./challenges";
import { getQuestion } from "./kb/bank";
import { syncGenerated } from "./kb/generated";
import { matchAnswer, suggestAnswer } from "./kb/matcher";
import { normalize } from "./kb/normalize";
import { addAnswers } from "./harvest";
import { GameError } from "./service";
import { mutate, read } from "./store";

/**
 * "Common misses": the wrong answers players type most, per question, with the answer they most likely meant. One
 * click accepts a miss as another spelling of that answer (added to the question, and everyone who typed it gets
 * their points), or dismisses it when it isn't a spelling of anything. Daily misses come from the games themselves;
 * Unlimited ones are counted as they happen (db.unlimitedMisses).
 */
export interface Miss {
  questionId: string;
  question: string;
  typed: string; // a real example of what was typed
  norm: string;
  count: number;
  suggestion: string | null; // the answer it most likely means
  answers: string[]; // every answer of the question, to pick another one
}

export async function commonMisses(limit = 150): Promise<Miss[]> {
  await syncGenerated();
  const days = await read((db) => Object.keys(db.plays));
  await loadChallenges(days);
  const tally = await read((db) => {
    const t = new Map<string, { qid: string; norm: string; raw: string; n: number }>();
    const add = (qid: string, norm: string, raw: string, n: number) => {
      if (!norm || db.missesDismissed[`${qid}|${norm}`]) return;
      const k = `${qid}|${norm}`, cur = t.get(k);
      if (cur) cur.n += n; else t.set(k, { qid, norm, raw, n });
    };
    for (const d of days) {
      const qs = questionsFor(d);
      for (const play of Object.values(db.plays[d])) play.answers.forEach((a, i) => {
        if (a && !a.key && !a.timedOut && a.raw && qs[i]) add(qs[i].id, normalize(a.raw), a.raw.slice(0, 80), 1);
      });
    }
    for (const [qid, m] of Object.entries(db.unlimitedMisses)) for (const [norm, v] of Object.entries(m)) add(qid, norm, v.raw, v.n);
    return [...t.values()];
  });
  const out: Miss[] = [];
  for (const m of tally.sort((a, b) => b.n - a.n)) {
    if (out.length >= limit) break;
    const q = getQuestion(m.qid);
    if (!q || matchAnswer(q, m.raw, { typos: false })) continue; // already accepted since
    out.push({ questionId: q.id, question: q.text, typed: m.raw, norm: m.norm, count: m.n, suggestion: suggestAnswer(q, m.raw)?.display ?? null, answers: q.answers.map((a) => a.display) });
  }
  return out;
}

/** Accept a miss as another spelling of `answer` (one of the question's answers). */
export async function acceptMiss(questionId: unknown, typed: unknown, answer: unknown) {
  const q = typeof questionId === "string" ? getQuestion(questionId) : undefined;
  if (!q) throw new GameError(404, "Question not found.");
  const a = q.answers.find((x) => x.display === answer);
  if (!a) throw new GameError(400, "Pick one of the question's answers.");
  const spelling = String(typed ?? "").trim().replace(/\|/g, " ").slice(0, 80);
  if (normalize(spelling).length < 2) throw new GameError(400, "Nothing to add.");
  return addAnswers(q.id, [`${a.display}|${spelling}`]);
}

/** Hide a miss that isn't a spelling of any answer. */
export async function dismissMiss(questionId: unknown, norm: unknown) {
  if (typeof questionId !== "string" || typeof norm !== "string" || !norm) throw new GameError(400, "Unknown miss.");
  return mutate((db) => { db.missesDismissed[`${questionId}|${norm}`] = Date.now(); return { ok: true }; });
}
