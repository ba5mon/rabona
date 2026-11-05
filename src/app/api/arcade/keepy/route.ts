import { handle, playerId } from "@/server/http";
import { arcadeAccess, keepyBoard, submitKeepy } from "@/server/arcade";

export const dynamic = "force-dynamic";
/** The Keepy-Uppy tables: ?period=daily (today) or alltime. ?access=1 only says whether you may play (locked for now). */
export const GET = (req: Request) =>
  handle(async () => {
    const q = new URL(req.url).searchParams;
    if (q.get("access")) return arcadeAccess();
    return keepyBoard(await playerId(), q.get("period"));
  });
/** A finished run: { day, taps: [frame, x, y][] }. The server replays it and keeps the player's best of the day. */
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return submitKeepy(await playerId(), body ?? {});
  });
