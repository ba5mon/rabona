import { syncCheckout } from "@/server/billing";
import { handle, signedInPlayerId } from "@/server/http";
import { GameError } from "@/server/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const id = (await req.json().catch(() => ({})))?.sessionId;
    if (typeof id !== "string" || !id.startsWith("cs_")) throw new GameError(400, "Bad session id.");
    await syncCheckout(await signedInPlayerId(), id);
    return { ok: true };
  });
