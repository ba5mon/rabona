import { handle, playerId } from "@/server/http";
import { createReport, reportOptions } from "@/server/reports";

export const dynamic = "force-dynamic";
/** GET ?date=YYYY-MM-DD — the questions this player can report for that day. */
export const GET = (req: Request) =>
  handle(async () => ({ options: await reportOptions(await playerId(), new URL(req.url).searchParams.get("date")) }));
/** POST { date, index, message } */
export const POST = (req: Request) =>
  handle(async () => createReport(await playerId(), await req.json().catch(() => ({}))));
