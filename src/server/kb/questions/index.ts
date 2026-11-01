import "server-only";
import type { QuestionDef } from "../types";
import { awards } from "./awards";
import { clubs } from "./clubs";
import { competitions } from "./competitions";
import { history } from "./history";
import { international } from "./international";
import { managers } from "./managers";
import { players } from "./players";
import { records } from "./records";
import { stadiums } from "./stadiums";
import { transfers } from "./transfers";

export const QUESTION_BANK: QuestionDef[] = [
  ...awards, ...clubs, ...competitions, ...history, ...international,
  ...managers, ...players, ...records, ...stadiums, ...transfers,
];
