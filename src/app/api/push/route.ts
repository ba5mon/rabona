import { handle, playerId } from "@/server/http";
import { pushStatus, subscribe, unsubscribe } from "@/server/push";

export const dynamic = "force-dynamic";

/** Reminder status for this device (?endpoint=...), plus the public key the browser subscribes with. */
export const GET = (req: Request) =>
  handle(async () => pushStatus(await playerId(), new URL(req.url).searchParams.get("endpoint")));

/** Turn on (or change the hour of) the daily reminder: { subscription, timeZone, hour }. */
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return subscribe(await playerId(), body?.subscription, body?.timeZone, body?.hour);
  });

/** Turn it off for this device: { endpoint }. */
export const DELETE = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return unsubscribe(await playerId(), body?.endpoint);
  });
