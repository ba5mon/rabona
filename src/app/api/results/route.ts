import { dateKey, isValidDateKey } from "@/server/daily";
import { handle, playerId } from "@/server/http";
import { GameError, results } from "@/server/service";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  handle(async () => {
    const d = new URL(req.url).searchParams.get("date") ?? dateKey();
    if (!isValidDateKey(d)) throw new GameError(400, "Bad date.");
    return results(await playerId(), d);
  });
