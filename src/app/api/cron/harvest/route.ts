import { timingSafeEqual } from "crypto";
import { runHarvest } from "@/server/harvest";
import { handle } from "@/server/http";
import { GameError } from "@/server/service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Weekly scheduled harvest (GitHub Actions). Authorized by `Authorization: Bearer $CRON_SECRET`. */
export const POST = (req: Request) =>
  handle(async () => {
    const secret = process.env.CRON_SECRET ?? "";
    const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
    if (!ok) throw new GameError(401, "Unauthorized.");
    return runHarvest({ limitNew: 10, limitRefresh: 10 });
  });
