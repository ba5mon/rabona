import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { syncGenerated } from "./kb/generated";
import { getQuestion } from "./kb/bank";
import { GameError } from "./service";
import { mutate } from "./store";

/**
 * "AI check" on /admin/schedule: Claude fact-checks one question's accepted answers and names the right answers that
 * are missing, searching the web for anything recent (transfers, new managers, this season's winners). Nothing is
 * changed by the check itself: the admin adds or removes what it found, one tap each.
 *
 * Needs ANTHROPIC_API_KEY on Render (a secret: set it there, never in the repo). One check is one API call with a
 * few web searches, roughly a few cents and up to a couple of minutes.
 */

const MODEL = "claude-opus-5-5";

export interface AiCheckResult {
  wrong: { answer: string; reason: string }[];
  missing: { answer: string; aliases: string[]; reason: string }[];
  summary: string;
  model: string;
}

const REPORT_TOOL = {
  name: "report_check",
  description: "Report the result of the fact-check. Call this exactly once, when you have finished checking.",
  strict: true,
  input_schema: {
    type: "object" as const,
    additionalProperties: false,
    required: ["wrong", "missing", "summary"],
    properties: {
      wrong: {
        type: "array",
        description: "Accepted answers that are factually wrong for this question. Copy each answer exactly as listed.",
        items: {
          type: "object", additionalProperties: false, required: ["answer", "reason"],
          properties: { answer: { type: "string" }, reason: { type: "string", description: "One sentence: why it's wrong." } },
        },
      },
      missing: {
        type: "array",
        description: "Correct answers that aren't accepted yet, most likely to be typed by players first.",
        items: {
          type: "object", additionalProperties: false, required: ["answer", "aliases", "reason"],
          properties: {
            answer: { type: "string", description: "Full name as commonly written, e.g. 'Ronald Araújo'." },
            aliases: { type: "array", items: { type: "string" }, description: "Short forms players type, e.g. 'Araujo'. Only unambiguous ones." },
            reason: { type: "string", description: "One sentence with the fact, e.g. 'Liverpool on loan from Barcelona since Aug 2026'." },
          },
        },
      },
      summary: { type: "string", description: "One or two sentences on the list overall." },
    },
  },
};

const SYSTEM = `You fact-check answer lists for RABONA, a daily football trivia game. Players type one answer to a question; any answer on the accepted list scores, anything else is marked wrong. Two kinds of mistake hurt players: a correct answer missing from the list (a right answer marked wrong) and a wrong answer on the list.

How the questions are meant:
- "has played for" a club means senior first-team football for that club, loans included. Youth or reserve teams only, or coaching there, do not count.
- "an X international" means at least one senior cap for that national team (unofficial matches don't count unless the list's other answers show they do).
- "head coach"/"manager" lists include caretakers and interim managers when the question says so.
- Dates or ranges in the question ("up to 2025", "1993–2025") limit the answers.

Be precise rather than exhaustive. Only report something wrong if you are confident it is wrong, and only report a missing answer if you are confident it is right. For missing answers, put first the ones players are most likely to type: famous names, recent transfers and appointments. Use web search to check anything recent or anything you are unsure of; your own knowledge may be out of date. When you're done, call report_check once.`;

/** Fact-check question `id` with Claude. */
export async function aiCheckQuestion(id: unknown): Promise<AiCheckResult> {
  if (!process.env.ANTHROPIC_API_KEY) throw new GameError(503, "The AI check needs ANTHROPIC_API_KEY on Render (Environment → add it as a secret).");
  if (typeof id !== "string" || !id) throw new GameError(400, "Which question?");
  await syncGenerated();
  const q = getQuestion(id);
  if (!q) throw new GameError(404, "Question not found.");

  const today = new Date().toISOString().slice(0, 10);
  const list = q.answers.map((a, i) => `${i + 1}. ${a.display}`).join("\n");
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{
    role: "user",
    content: `Today is ${today}.\n\nQuestion: ${q.text}\n\nAccepted answers (${q.answers.length}):\n${list}\n\nCheck the list: which accepted answers are wrong, and which correct answers are missing?`,
  }];

  for (let turn = 0; turn < 8; turn++) {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // a declined request is re-run on a fallback model in the same call
      output_config: { effort: "high" },
      system: SYSTEM,
      tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 8 }, REPORT_TOOL],
      messages,
    });
    if (res.stop_reason === "refusal") throw new GameError(502, "Claude declined to check this question.");
    const call = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === "report_check");
    if (call) return { ...parseReport(call.input, q.answers.map((a) => a.display)), model: res.model };
    if (res.stop_reason === "max_tokens") throw new GameError(502, "The check ran too long. Try again.");
    messages.push({ role: "assistant", content: res.content });
    // pause_turn: a long server-side search turn; sending the turn back lets it continue. Otherwise ask for the report.
    if (res.stop_reason !== "pause_turn") messages.push({ role: "user", content: "Call report_check now with what you found." });
  }
  throw new GameError(502, "The check didn't finish. Try again.");
}

/** Validate the tool input (the schema is strict, but never trust it blindly) and keep only listed answers as "wrong". */
function parseReport(input: unknown, accepted: string[]): Omit<AiCheckResult, "model"> {
  const o = (input ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 300) : "");
  const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  const listed = new Set(accepted);
  return {
    wrong: arr(o.wrong).map((w) => ({ answer: str(w.answer), reason: str(w.reason) })).filter((w) => listed.has(w.answer)).slice(0, 30),
    missing: arr(o.missing)
      .map((m) => ({ answer: str(m.answer).replace(/\|/g, " "), aliases: arr(m.aliases).map(str).map((a) => a.replace(/\|/g, " ")).filter(Boolean).slice(0, 6), reason: str(m.reason) }))
      .filter((m) => m.answer).slice(0, 30),
    summary: str(o.summary),
  };
}

/**
 * Remove accepted answers an admin confirmed are wrong (db.removedAnswers, by canonical name). Works for every kind
 * of question. Never takes points away: answers already given keep the key and points they were marked with.
 */
export async function removeAnswers(id: unknown, names: unknown): Promise<{ removed: number }> {
  if (typeof id !== "string" || !id) throw new GameError(400, "Which question?");
  await syncGenerated();
  const q = getQuestion(id);
  if (!q) throw new GameError(404, "Question not found.");
  const wanted = (Array.isArray(names) ? names : []).map((n) => String(n ?? "").trim()).filter(Boolean);
  const real = wanted.filter((n) => q.answers.some((a) => a.display === n));
  if (!real.length) throw new GameError(400, "None of those answers is on this question.");
  if (real.length >= q.answers.length) throw new GameError(400, "A question needs at least one accepted answer.");
  await mutate((db) => {
    const now = db.removedAnswers[id] ?? [];
    db.removedAnswers[id] = [...now, ...real.filter((n) => !now.includes(n))];
  });
  await syncGenerated();
  return { removed: real.length };
}
