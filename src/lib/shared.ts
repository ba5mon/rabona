import type { Look } from "./store-items";
// Client-safe shared types and constants. Nothing in here reveals answers.

export type Category =
  | "players"
  | "clubs"
  | "international"
  | "competitions"
  | "history"
  | "awards"
  | "managers"
  | "stadiums"
  | "transfers"
  | "records";

export const CATEGORY_LABELS: Record<Category, string> = {
  players: "Players",
  clubs: "Clubs",
  international: "International",
  competitions: "Competitions",
  history: "History",
  awards: "Awards",
  managers: "Managers",
  stadiums: "Stadiums",
  transfers: "Transfers",
  records: "Records",
};

export type RarityId = "common" | "unusual" | "rare" | "very_rare" | "legendary" | "one_in_a_million";

export interface RarityTier {
  id: RarityId;
  label: string;
  points: number;
  emoji: string;
  color: string; // CSS colour used for chips and glows
  blurb: string;
}

export const RARITY_TIERS: RarityTier[] = [
  { id: "common", label: "Common", points: 10, emoji: "⚪", color: "#d9d4ff", blurb: "The obvious answers most fans reach for" },
  { id: "unusual", label: "Unusual", points: 15, emoji: "🟢", color: "#7cf03d", blurb: "Well known, just past the first names" },
  { id: "rare", label: "Rare", points: 30, emoji: "🔵", color: "#3ee6ff", blurb: "A good answer beyond the usual suspects" },
  { id: "very_rare", label: "Very Rare", points: 60, emoji: "🟣", color: "#c77dff", blurb: "Uncommon, for fans who know their football" },
  { id: "legendary", label: "Legendary", points: 85, emoji: "🟠", color: "#ff9f1c", blurb: "A real deep cut" },
  { id: "one_in_a_million", label: "One in a Million", points: 100, emoji: "🌟", color: "#ffd23f", blurb: "The most obscure answers to a question" },
];

export const TIER_BY_ID = Object.fromEntries(RARITY_TIERS.map((t) => [t.id, t])) as Record<RarityId, RarityTier>;

export const QUESTIONS_PER_DAY = 7;
export const QUESTION_SECONDS = 25;
export const MAX_SCORE = QUESTIONS_PER_DAY * 100;
export const GAME_NAME = "RABONA";

export interface Avatar {
  color: number; // index into KIT_COLORS
  pattern: Pattern;
  number: number;
}

/** The first FREE_PATTERNS patterns and FREE_COLORS colourways are free; the rest are bought in the store. */
export type Pattern = "plain" | "stripes" | "hoops" | "sash" | "halves" | "checks" | "pinstripe" | "chevron" | "quarters" | "camo";
export const FREE_COLORS = 12;

export const KIT_COLORS: [string, string][] = [
  ["#16a34a", "#ffffff"],
  ["#dc2626", "#ffffff"],
  ["#1d4ed8", "#ffffff"],
  ["#111827", "#e5e7eb"],
  ["#ffffff", "#111827"],
  ["#facc15", "#111827"],
  ["#7c3aed", "#facc15"],
  ["#0ea5e9", "#0b1f3a"],
  ["#ea580c", "#111827"],
  ["#7f1d1d", "#38bdf8"],
  ["#0f766e", "#fde68a"],
  ["#db2777", "#111827"],
  // Store colourways (index ≥ FREE_COLORS).
  ["#111111", "#d4a017"], // black & gold
  ["#39ff14", "#0b0b0b"], // neon
  ["#e5e4e2", "#1e3a8a"], // platinum
  ["#5b21b6", "#22d3ee"], // galaxy
  ["#b91c1c", "#fbbf24"], // fire
  ["#14532d", "#f5f5dc"], // vintage
];

export const PATTERNS: Pattern[] = ["plain", "stripes", "hoops", "sash", "halves", "checks", "pinstripe", "chevron", "quarters", "camo"];
export const FREE_PATTERNS = 5;

export function encodeAvatar(a: Avatar): string {
  return `${a.color}-${a.pattern}-${a.number}`;
}

export function decodeAvatar(s: string | undefined | null): Avatar {
  const [c, p, n] = (s ?? "").split("-");
  const color = Number(c);
  const number = Number(n);
  return {
    color: Number.isInteger(color) && color >= 0 && color < KIT_COLORS.length ? color : 0,
    pattern: (PATTERNS as string[]).includes(p) ? (p as Avatar["pattern"]) : "plain",
    number: Number.isInteger(number) && number >= 1 && number <= 99 ? number : 10,
  };
}

// ---- API payload types ----

export interface DailyInfo {
  date: string;
  number: number;
  resetAt: string;
  status: "not_started" | "in_progress" | "completed";
  answeredCount: number;
  categories: Category[];
  realPlayersToday: number;
  player: PublicPlayer;
  streak: number;
  scoreSoFar: number; // live points from questions already answered today
  goalsSoFar: number; // correct answers so far today
  friendRequests: number; // requests waiting for this player to accept
  totalPlayers: number; // everyone who has ever answered a daily question
}

/** A player found by name search, or in a friend request. Never carries the friend code. */
export interface FriendCandidate {
  id: string;
  name: string;
  avatar: string;
  tag: string; // short public tag to tell apart players with the same name
  vip: boolean;
  status: "none" | "requested" | "incoming" | "friend";
}

export interface FriendRequests {
  incoming: FriendCandidate[]; // waiting for you to accept
  outgoing: FriendCandidate[]; // you asked, waiting for them
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  friendCode: string;
  vip: boolean; // active RABONA Unlimited subscriber
  look?: Look;
}

export type AwardKind = "week" | "month" | "year";
export interface Trophy { kind: AwardKind; key: string; points: number; from: string; to: string }

export interface ServedQuestion {
  index: number;
  text: string;
  category: Category;
  difficulty: 1 | 2 | 3;
  remainingMs: number;
  durationMs: number;
  /** Back after a reload with a "Did you mean …?" still open. */
  pending?: AnswerSuggestion;
}

export interface AnswerReveal {
  index: number;
  submitted: string;
  correct: boolean;
  timedOut: boolean;
  matched: string | null;
  rarity: RarityId | null;
  points: number;
  sameRealCount: number; // other players with the same answer (shown for interest; it doesn't change points)
  realValidCount: number;
  share: number; // fraction of players' correct answers that were this one (0..1)
  done: boolean;
}

/** Sent instead of a reveal when the answer is close to an accepted one: the player confirms or refuses it. */
export interface AnswerSuggestion {
  index: number;
  submitted: string;
  suggestion: string; // "Did you mean …?"
  /** "Which one?" choices (2+), e.g. "Cristiano Ronaldo (CR7)" and "Ronaldo (R9)"; confirm with the option's index. */
  options?: string[];
}

export interface TopAnswer {
  answer: string;
  real: number;
  share: number;
  rarity: RarityId;
}

export interface QuestionResult {
  index: number;
  text: string;
  category: Category;
  difficulty: 1 | 2 | 3;
  submitted: string | null;
  matched: string | null;
  correct: boolean;
  timedOut: boolean;
  rarity: RarityId | null;
  points: number;
  realValidCount: number;
  topAnswers: TopAnswer[];
  validAnswerPool: number;
  /** The most obscure correct answer any player gave that day (even outside the most given). */
  rarestGiven: { answer: string; rarity: RarityId; real: number } | null;
  /** Up to three top-tier answers nobody gave. null while the day is still being played (they unlock at the reset). */
  deepCuts: { answer: string; rarity: RarityId }[] | null;
}

export interface ResultsPayload {
  date: string;
  number: number;
  isToday: boolean;
  played: boolean;
  completed: boolean;
  total: number;
  questions: QuestionResult[];
  stats: {
    realPlayers: number;
    averageScore: number | null;
    highestScore: number | null;
    rank: number | null;
  };
  streak: number;
  personalBest: number | null;
  player: PublicPlayer;
}

export interface LeaderboardRow {
  rank: number;
  playerId: string;
  name: string;
  avatar: string;
  score: number;
  games: number;
  streak: number;
  isYou: boolean;
  vip: boolean; // active RABONA Unlimited subscriber
  /** Awards this player currently holds (Player of the Week / Month / Year): a badge by their name. */
  holds?: AwardKind[];
  /** Store look: background, frame, name colour, flair. */
  look?: Look;
}

export interface ProfilePayload {
  player: PublicPlayer;
  /** Every award won, newest first, and the ones held right now. */
  trophies: Trophy[];
  holds: AwardKind[];
  stats: {
    gamesPlayed: number;
    totalPoints: number;
    averageScore: number | null;
    bestScore: number | null;
    bestDate: string | null;
    currentStreak: number;
    longestStreak: number;
    correctRate: number | null;
    rarityCounts: Record<RarityId | "wrong", number>;
  };
  history: { date: string; number: number; score: number }[];
  friends: PublicPlayer[];
  friendRequests: FriendRequests;
  unlimited: { answered: number; correct: number; points: number; sets: number; bestSet: number } | null;
}

// ---- The pitch: points map to distance upfield (700 = top corner of the opposition goal) ----

export const PITCH_ZONES: { from: number; name: string }[] = [
  { from: 0, name: "Goal kick" },
  { from: 37, name: "Own box" },
  { from: 110, name: "Defensive third" },
  { from: 233, name: "Own half" },
  { from: 340, name: "Centre circle" },
  { from: 361, name: "Opposition half" },
  { from: 467, name: "Final third" },
  { from: 520, name: "Shooting range" },
  { from: 590, name: "In the box" },
  { from: 663, name: "Six-yard box" },
  { from: 700, name: "Top bins" },
];

export function zoneFor(points: number) {
  return [...PITCH_ZONES].reverse().find((z) => points >= z.from)!.name;
}

/** Metres travelled up a 105 m pitch. */
export const metresFor = (points: number) => Math.round((Math.min(points, MAX_SCORE) / MAX_SCORE) * 105);

// ---- Accounts, billing, unlimited ----

/** The two RABONA Unlimited plans. Yearly = $45 vs $60 for twelve months: 25% off. */
export type Plan = "monthly" | "yearly";
export const PLANS: Record<Plan, { price: string; per: string; short: string; perMonth: string; save: string | null }> = {
  monthly: { price: "$5", per: "month", short: "/mo", perMonth: "$5", save: null },
  yearly: { price: "$45", per: "year", short: "/yr", perMonth: "$3.75", save: "25%" },
};

/** Founder's Pass: one payment for lifetime Unlimited, only for the first FOUNDER_LIMIT buyers. */
export const FOUNDER = { price: "$10", limit: 50 } as const; // $30 until 2 Dec 2026 (the price itself is set in Paddle)
/** What a checkout sells: a subscription plan, or the one-time Founder's Pass. */
export type CheckoutPlan = Plan | "lifetime";

export interface AccountInfo {
  signedIn: boolean;
  /** The current player, guest or signed in. needsName: show the first-visit "pick your name" prompt. */
  player: { name: string; needsName: boolean } | null;
  name: string | null;
  email: string | null;
  image: string | null;
  provider: string | null;
  subscription: { active: boolean; status: string; renewsAt: string | null; cancelAtPeriodEnd: boolean; test: boolean; paymentFailed: boolean; plan: Plan } | null;
  /** Unlimited from a voucher (no billing): ends on this date. null when none is running. */
  voucherUntil: string | null;
  providers: { google: boolean; dev: boolean };
  billing: { paddle: boolean; test: boolean; yearly: boolean; founder: { enabled: boolean; left: number } };
  /** Owns the lifetime Founder's Pass. */
  lifetime: boolean;
}

/** A question a player can report: its text and what they answered (null if they didn't answer it). */
export interface ReportOption { index: number; text: string; submitted: string | null; correct: boolean | null }

/** A redeemed voucher: Unlimited until this date. */
export interface VoucherInfo { until: string; days: number }

export interface UnlimitedInfo {
  subscribed: boolean;
  signedIn: boolean;
  setIndex: number;
  setPoints: number;
  setGoals: number;
  stats: { answered: number; correct: number; points: number; sets: number; bestSet: number };
  available: number;
}
