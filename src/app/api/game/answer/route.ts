import { handle, playerId } from "@/server/http";
import { GameError, submitAnswer } from "@/server/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => null);
    if (!body || typeof body.index !== "number") throw new GameError(400, "Bad request.");
    const confirm = typeof body.confirm === "boolean" || Number.isInteger(body.confirm) ? body.confirm : undefined;
    return submitAnswer(await playerId(), body.index, typeof body.answer === "string" ? body.answer : "", confirm);
  });
