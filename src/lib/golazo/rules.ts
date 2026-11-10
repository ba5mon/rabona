/**
 * DAILY GOLAZO's numbers, for the screen. The questions, the answer checks and the scoring live on the server
 * (src/server/golazo.ts), so they can't be read from the page or faked: three runs a day, five questions a run,
 * 20 seconds a question. Right: 100 + up to 100 for speed. Wrong (or out of time): −50 and the spare heart, but you
 * keep the ball; the second wrong answer gets you tackled. The goal: +250.
 */
export type Result = "beat" | "miss" | "out";
export const SECONDS = 20, RUNS_A_DAY = 3, PER_RUN = 5;
export const GOAL = 250, MISS = 50, SPARE = 1;
