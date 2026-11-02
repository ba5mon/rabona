import { handle, playerId } from "@/server/http";
import { leaderboard, type Period } from "@/server/service";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  handle(async () => {
    const sp = new URL(req.url).searchParams;
    const p = sp.get("period");
    const period: Period = p === "weekly" || p === "monthly" || p === "alltime" ? p : "daily";
    return leaderboard(await playerId(), period, sp.get("friends") === "1");
  });
