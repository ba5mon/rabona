import { syncCheckout } from "@/server/billing";
import { handle, signedInPlayerId } from "@/server/http";
import { GameError } from "@/server/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const id = (await req.json().catch(() => ({})))?.transactionId;
    if (typeof id !== "string" || !/^txn_[a-z\d]+$/.test(id)) throw new GameError(400, "Bad transaction id.");
    await syncCheckout(await signedInPlayerId(), id);
    return { ok: true };
  });
