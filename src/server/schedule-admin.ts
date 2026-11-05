import "server-only";
import type { RarityId } from "@/lib/shared";
import { loadChallenges, questionsFor } from "./challenges";
import { addDays, dateKey } from "./daily";
import { isReserve, isUnlimitedOnly } from "./kb/bank";
import { QUESTION_BANK } from "./kb/questions";
import { read } from "./store";

/**
 * Admin view of the daily schedule (/admin/schedule): the last week, today and the days ahead, with each
 * question's accepted answers and the wrong answers players gave most (the quickest way to spot a correct answer
 * that's missing), plus open reports. Answers can be added to any question from there (harvest/addAnswers).
 */
const HAND = new Set(QUESTION_BANK.map((q) => q.id));

export interface ScheduledQuestion {
  index: number; id: string; text: string; source: "hand-written" | "harvested" | "daily reserve" | "unlimited bank";
  answers: { display: string; tier: RarityId }[];
  added: string[]; // admin-added answers
  players: number; correct: number;
  wrong: { answer: string; count: number }[];
  reports: number;
}
export interface ScheduledDay { date: string; when: "past" | "today" | "ahead"; questions: ScheduledQuestion[] }

export async function adminSchedule(): Promise<ScheduledDay[]> {
  const today = dateKey();
  const dates = Array.from({ length: 10 }, (_, i) => addDays(today, i - 7)); // 7 days back, today, 2 ahead
  await loadChallenges(dates);
  const scheduled = await read((db) => new Set(Object.keys(db.challenges)));
  return read((db) =>
    dates.filter((d) => scheduled.has(d)).reverse().map((date): ScheduledDay => {
      const plays = Object.values(db.plays[date] ?? {});
      return {
        date, when: date < today ? "past" : date === today ? "today" : "ahead",
        questions: questionsFor(date).map((q, index): ScheduledQuestion => {
          const given = plays.map((p) => p.answers[index]).filter((a) => a && !a.timedOut);
          const wrong = new Map<string, { answer: string; count: number }>();
          for (const a of given) {
            if (!a || a.key || !a.raw) continue;
            const k = a.raw.trim().toLowerCase();
            const w = wrong.get(k) ?? { answer: a.raw.trim(), count: 0 };
            w.count++;
            wrong.set(k, w);
          }
          return {
            index, id: q.id, text: q.text,
            source: HAND.has(q.id) ? "hand-written" : q.id.startsWith("wd-") ? "harvested" : isReserve(q.id) ? "daily reserve" : isUnlimitedOnly(q.id) ? "unlimited bank" : "harvested",
            answers: q.answers.map((a) => ({ display: a.display, tier: a.tier })),
            added: db.extraAnswers[q.id] ?? [],
            players: given.length, correct: given.filter((a) => a?.key).length,
            wrong: [...wrong.values()].sort((a, b) => b.count - a.count).slice(0, 12),
            reports: Object.values(db.reports).filter((r) => r.status === "open" && r.date === date && r.index === index).length,
          };
        }),
      };
    }),
  );
}
