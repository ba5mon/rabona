import "server-only";
import { isActive } from "./access";
import { addDays, dateKey } from "./daily";
import { streaks } from "./service";
import { read } from "./store";

export interface DayStat { date: string; active: number; finished: number; firstTime: number }
export interface WindowStat { started: number; finished: number }
export interface AdminStats {
  today: string;
  windows: { today: WindowStat; week: WindowStat; month: WindowStat };
  series: DayStat[]; // last 30 days, oldest first
  totals: { profiles: number; signedIn: number; everPlayed: number; activeStreaks: number; unlimitedPlayers: number };
  subscribers: { monthly: number; yearly: number; cancelling: number; cancelledLast30: number };
}

const SERIES_DAYS = 30;

/** Admin dashboard numbers, counted straight from the game's own data (no tracking). Read-only. */
export function adminStats(): Promise<AdminStats> {
  return read((db) => {
    const today = dateKey();
    const firstPlay = new Map<string, string>();
    const finishedDates = new Map<string, string[]>();
    for (const date of Object.keys(db.plays).sort()) {
      for (const [id, play] of Object.entries(db.plays[date])) {
        if (!firstPlay.has(id)) firstPlay.set(id, date);
        if (play.finishedAt) finishedDates.set(id, [...(finishedDates.get(id) ?? []), date]);
      }
    }

    const series: DayStat[] = [];
    for (let i = SERIES_DAYS - 1; i >= 0; i--) {
      const date = addDays(today, -i);
      const day = Object.entries(db.plays[date] ?? {});
      series.push({
        date,
        active: day.length,
        finished: day.filter(([, p]) => p.finishedAt).length,
        firstTime: day.filter(([id]) => firstPlay.get(id) === date).length,
      });
    }
    // Unique players over a window (someone who played on 3 days counts once).
    const window = (days: number): WindowStat => {
      const started = new Set<string>(), finished = new Set<string>();
      for (let i = 0; i < days; i++) {
        for (const [id, p] of Object.entries(db.plays[addDays(today, -i)] ?? {})) {
          started.add(id);
          if (p.finishedAt) finished.add(id);
        }
      }
      return { started: started.size, finished: finished.size };
    };

    const players = Object.values(db.players);
    const subs = players.map((p) => p.subscription).filter((s) => s && !s.test && isActive(s));
    const monthAgo = Date.now() - SERIES_DAYS * 864e5;
    return {
      today,
      windows: { today: window(1), week: window(7), month: window(SERIES_DAYS) },
      series,
      totals: {
        profiles: players.length,
        signedIn: players.filter((p) => p.account).length,
        everPlayed: firstPlay.size,
        activeStreaks: [...finishedDates.values()].filter((d) => streaks(d, today).current >= 2).length,
        unlimitedPlayers: players.filter((p) => (p.unlimited?.answered ?? 0) > 0).length,
      },
      subscribers: {
        monthly: subs.filter((s) => (s!.plan ?? "monthly") === "monthly").length,
        yearly: subs.filter((s) => s!.plan === "yearly").length,
        cancelling: subs.filter((s) => s!.cancelAtPeriodEnd).length,
        cancelledLast30: Object.values(db.paddleSubscriptions).filter((s) => s.canceledAt && s.canceledAt >= monthAgo).length,
      },
    };
  });
}
