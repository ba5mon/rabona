/**
 * Coins, achievements and daily tasks: the definitions shared by the server (which awards them) and the pages
 * (which show them). Coins are earned only, never bought; they're spent in the store.
 */

/** What a player's progress is measured on (computed on the server from their games, see server/economy.ts). */
export type Metric =
  | "games" | "longestStreak" | "bestScore" | "perfectGames" | "rareAnswers" | "legendaryAnswers" | "millionAnswers"
  | "unlimitedCorrect" | "keepyBest" | "friends" | "bestDailyRank" | "weekTrophies" | "monthTrophies" | "yearTrophies"
  | "itemsOwned" | "kitChanged";

export interface AchievementDef {
  id: string; name: string; description: string; coins: number; icon: string;
  metric: Metric; goal: number;
  /** For ranks the goal is reached by being at or below it (a best finish of 3rd meets "top 3"). */
  lowerIsBetter?: boolean;
  arcade?: boolean; // only shown once Keepy-Uppy is open
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "kickoff", name: "Kick-off", description: "Finish your first daily game", coins: 50, icon: "ball", metric: "games", goal: 1 },
  { id: "regular", name: "Regular", description: "Finish 10 daily games", coins: 100, icon: "calendar", metric: "games", goal: 10 },
  { id: "season-ticket", name: "Season ticket", description: "Finish 50 daily games", coins: 300, icon: "ticket", metric: "games", goal: 50 },
  { id: "centurion", name: "Centurion", description: "Finish 100 daily games", coins: 600, icon: "shirt", metric: "games", goal: 100 },
  { id: "hat-trick", name: "Hat-trick", description: "Play 3 days in a row", coins: 75, icon: "flame", metric: "longestStreak", goal: 3 },
  { id: "full-week", name: "Full week", description: "Play 7 days in a row", coins: 200, icon: "flame", metric: "longestStreak", goal: 7 },
  { id: "iron-man", name: "Iron man", description: "Play 30 days in a row", coins: 1000, icon: "flame", metric: "longestStreak", goal: 30 },
  { id: "big-night", name: "Big night", description: "Score 300 points in one game", coins: 150, icon: "star", metric: "bestScore", goal: 300 },
  { id: "masterclass", name: "Masterclass", description: "Score 500 points in one game", coins: 400, icon: "bolt", metric: "bestScore", goal: 500 },
  { id: "clean-sheet", name: "Clean sheet", description: "Get all 7 answers right in a daily game", coins: 200, icon: "glove", metric: "perfectGames", goal: 1 },
  { id: "off-the-path", name: "Off the beaten path", description: "Give a Rare answer or better", coins: 50, icon: "gem", metric: "rareAnswers", goal: 1 },
  { id: "deep-cut", name: "Deep cut", description: "Give a Legendary answer or better", coins: 150, icon: "gem", metric: "legendaryAnswers", goal: 1 },
  { id: "one-in-a-million", name: "One in a million", description: "Give a One in a Million answer", coins: 300, icon: "star", metric: "millionAnswers", goal: 1 },
  { id: "collector", name: "Collector", description: "Give 25 Legendary answers or better", coins: 800, icon: "gem", metric: "legendaryAnswers", goal: 25 },
  { id: "marathon", name: "Marathon", description: "Get 100 Unlimited answers right", coins: 150, icon: "infinity", metric: "unlimitedCorrect", goal: 100 },
  { id: "encyclopedia", name: "Encyclopedia", description: "Get 1,000 Unlimited answers right", coins: 1000, icon: "book", metric: "unlimitedCorrect", goal: 1000 },
  { id: "juggler", name: "Juggler", description: "Reach 25 in Keepy-Uppy", coins: 100, icon: "ball", metric: "keepyBest", goal: 25, arcade: true },
  { id: "freestyler", name: "Freestyler", description: "Reach 100 in Keepy-Uppy", coins: 400, icon: "boot", metric: "keepyBest", goal: 100, arcade: true },
  { id: "squad", name: "Squad", description: "Have 3 friends", coins: 100, icon: "people", metric: "friends", goal: 3 },
  { id: "top-ten", name: "Top ten", description: "Finish a day in the top 10", coins: 150, icon: "medal", metric: "bestDailyRank", goal: 10, lowerIsBetter: true },
  { id: "podium", name: "Podium", description: "Finish a day in the top 3", coins: 400, icon: "medal", metric: "bestDailyRank", goal: 3, lowerIsBetter: true },
  { id: "matchday-winner", name: "Matchday winner", description: "Finish a day 1st", coins: 800, icon: "trophy", metric: "bestDailyRank", goal: 1, lowerIsBetter: true },
  { id: "potw", name: "Player of the Week", description: "Win Player of the Week", coins: 300, icon: "medal", metric: "weekTrophies", goal: 1 },
  { id: "potm", name: "Player of the Month", description: "Win Player of the Month", coins: 800, icon: "trophy", metric: "monthTrophies", goal: 1 },
  { id: "poty", name: "Player of the Year", description: "Win Player of the Year", coins: 2000, icon: "crown", metric: "yearTrophies", goal: 1 },
  { id: "kit-man", name: "Kit man", description: "Change your kit on your profile", coins: 25, icon: "shirt", metric: "kitChanged", goal: 1 },
  { id: "first-signing", name: "First signing", description: "Buy something in the store", coins: 50, icon: "bag", metric: "itemsOwned", goal: 1 },
];

/** Daily tasks: reset at 00:00 UTC; the coins are added as soon as a task is done. */
export interface TaskDef { id: string; name: string; coins: number; arcade?: boolean }
export const DAILY_TASKS: TaskDef[] = [
  { id: "play", name: "Finish today's game", coins: 20 },
  { id: "score150", name: "Score 150+ points today", coins: 30 },
  { id: "rare", name: "Give a Rare answer or better today", coins: 30 },
  { id: "keepy", name: "Play Keepy-Uppy today", coins: 15, arcade: true },
];

/** Coins for where a day finished on the daily table and on Keepy-Uppy (top 50 only), and for trophies. */
export const DAILY_RANK_COINS = (rank: number) => (rank === 1 ? 100 : rank === 2 ? 75 : rank === 3 ? 50 : rank <= 10 ? 25 : rank <= 50 ? 10 : 0);
export const KEEPY_RANK_COINS = (rank: number) => (rank === 1 ? 60 : rank === 2 ? 45 : rank === 3 ? 30 : rank <= 10 ? 15 : rank <= 50 ? 5 : 0);
export const AWARD_COINS = { week: 500, month: 1500, year: 5000 } as const;

export interface CoinEntry { at: number; amount: number; reason: string }

export interface EconomyPayload {
  coins: number;
  log: CoinEntry[];
  achievements: { id: string; progress: number; goal: number; unlockedAt: number | null }[];
  tasks: { id: string; done: boolean }[];
  arcadeOpen: boolean;
}
