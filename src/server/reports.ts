import "server-only";
import { randomUUID } from "crypto";
import type { ReportOption } from "@/lib/shared";
import { loadChallenges, questionsFor } from "./challenges";
import { dateKey } from "./daily";
import { GameError, ensurePlayer } from "./service";
import { mutate, read } from "./store";

/**
 * "Report a question": players flag a daily question with a problem (a correct answer marked wrong, a wrong
 * question…). They can report a question they've answered, or any question of a past day; today's unanswered
 * questions stay hidden, so the form can't spoil the game. Admins read and resolve reports at /admin/reports.
 */

const PER_DAY = 10;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The questions this player can report for `date`, with what they answered. */
export async function reportOptions(playerId: string, date: unknown): Promise<ReportOption[]> {
  await ensurePlayer(playerId);
  const d = typeof date === "string" && DATE.test(date) ? date : dateKey();
  if (d > dateKey()) return [];
  await loadChallenges([d]);
  const qs = questionsFor(d);
  return read((db) => {
    const play = db.plays[d]?.[playerId];
    return qs.flatMap((q, index): ReportOption[] => {
      const a = play?.answers[index] ?? null;
      if (d === dateKey() && !a) return []; // today's questions only once answered
      return [{ index, text: q.text, submitted: a?.raw || null, correct: a ? !!a.key : null }];
    });
  });
}

export async function createReport(playerId: string, body: { date?: unknown; index?: unknown; message?: unknown }) {
  const player = await ensurePlayer(playerId);
  const date = typeof body.date === "string" && DATE.test(body.date) ? body.date : null;
  if (!date || date > dateKey()) throw new GameError(400, "Pick the day of the game.");
  const message = typeof body.message === "string" ? body.message.trim().replace(/\s+/g, " ").slice(0, 600) : "";
  if (message.length < 5) throw new GameError(400, "Tell us what's wrong (a few words are enough).");
  const options = await reportOptions(playerId, date);
  const index = typeof body.index === "number" ? body.index : null;
  const opt = index === null ? null : options.find((o) => o.index === index);
  if (index !== null && !opt) throw new GameError(400, "You can only report questions you've answered, or past days' questions.");
  await loadChallenges([date]);
  return mutate((db) => {
    const recent = Object.values(db.reports).filter((r) => r.playerId === playerId && Date.now() - r.createdAt < 86_400_000);
    if (recent.length >= PER_DAY) throw new GameError(429, "Thanks for all the reports! You can send more tomorrow.");
    const q = index !== null ? questionsFor(date)[index] : null;
    const id = randomUUID();
    db.reports[id] = {
      id, playerId, playerName: player.name, date, index, questionId: q?.id ?? null, questionText: q?.text ?? "",
      submitted: opt?.submitted ?? null, markedCorrect: opt?.correct ?? null, message,
      createdAt: Date.now(), status: "open", resolvedAt: null, resolvedBy: null,
    };
    return { ok: true };
  });
}

export async function listReports() {
  return read((db) => Object.values(db.reports).sort((a, b) => Number(a.status === "resolved") - Number(b.status === "resolved") || b.createdAt - a.createdAt));
}

export async function setReportStatus(id: unknown, resolved: unknown, by: string) {
  return mutate((db) => {
    const r = typeof id === "string" ? db.reports[id] : undefined;
    if (!r) throw new GameError(404, "Report not found.");
    r.status = resolved === false ? "open" : "resolved";
    r.resolvedAt = r.status === "resolved" ? Date.now() : null;
    r.resolvedBy = r.status === "resolved" ? by : null;
    return r;
  });
}

export async function openReportCount(): Promise<number> {
  return read((db) => Object.values(db.reports).filter((r) => r.status === "open").length);
}
