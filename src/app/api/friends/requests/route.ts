import { cancelRequest, requestFriend, respondToRequest } from "@/server/friends";
import { handle, playerId } from "@/server/http";

export const dynamic = "force-dynamic";
const body = (req: Request) => req.json().catch(() => ({}));

/** Send a friend request: { id }. */
export const POST = (req: Request) => handle(async () => requestFriend(await playerId(), (await body(req))?.id));
/** Answer a request you received: { id, accept: boolean }. */
export const PATCH = (req: Request) =>
  handle(async () => { const b = await body(req); return respondToRequest(await playerId(), b?.id, b?.accept); });
/** Withdraw a request you sent: { id }. */
export const DELETE = (req: Request) => handle(async () => cancelRequest(await playerId(), (await body(req))?.id));
