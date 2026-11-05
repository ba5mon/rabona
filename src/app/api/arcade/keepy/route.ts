import { handle, playerId } from "@/server/http";
import { keepyBoard, submitKeepy } from "@/server/arcade";

export const dynamic = "force-dynamic";
/** The Keepy-Uppy tables: ?period=daily (today) or alltime. */
export const GET = (req: Request) => handle(async () => keepyBoard(await playerId(), new URL(req.url).searchParams.get("period")));
/** A finished run: { day, taps: [frame, x, y][] }. The server replays it and keeps the player's best of the day. */
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return submitKeepy(await playerId(), body ?? {});
  });
