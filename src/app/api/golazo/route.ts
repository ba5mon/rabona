import { handle, playerId } from "@/server/http";
import { GameError } from "@/server/service";
import { answerQuestion, golazoAccess, golazoBoard, golazoState, startRun } from "@/server/golazo";

export const dynamic = "force-dynamic";
/**
 * DAILY GOLAZO. GET: whether it's open and whether you're an admin; ?state=1 today's runs (and the run in progress);
 * ?board=daily|alltime the tables. POST { action: "start" } kicks off the next run; { action: "answer", text, qid }
 * answers the current question (empty text = out of time); a close spelling comes back as { suggest } ("Did you
 * mean …?"), answered with { action: "answer", qid, confirm: true | false }.
 */
export const GET = (req: Request) =>
  handle(async () => {
    const q = new URL(req.url).searchParams;
    if (q.get("state")) return golazoState(await playerId());
    if (q.get("board")) return golazoBoard(await playerId(), q.get("board"));
    return golazoAccess();
  });
export const POST = (req: Request) =>
  handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { action?: string; text?: unknown; qid?: unknown; confirm?: unknown };
    if (body.action === "start") return startRun(await playerId());
    if (body.action === "answer") return answerQuestion(await playerId(), body);
    throw new GameError(400, "Unknown action.");
  });
