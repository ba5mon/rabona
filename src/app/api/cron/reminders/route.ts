import { timingSafeEqual } from "crypto";
import { handle } from "@/server/http";
import { sendDueReminders } from "@/server/push";
import { GameError } from "@/server/service";

export const dynamic = "force-dynamic";

/**
 * Sends any reminders that are due now. The server already does this on its own every few minutes
 * (src/instrumentation.ts); this route is for a manual run. Authorized by `Authorization: Bearer $CRON_SECRET`.
 */
export const POST = (req: Request) =>
  handle(async () => {
    const secret = process.env.CRON_SECRET ?? "";
    const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
    if (!ok) throw new GameError(401, "Unauthorized.");
    return { sent: await sendDueReminders() };
  });
