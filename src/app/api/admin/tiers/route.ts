import { handle, requireAdmin } from "@/server/http";
import { tierDay } from "@/server/tier-admin";

export const dynamic = "force-dynamic";
/** One day's seven questions (?date=YYYY-MM-DD, tomorrow by default) with the neighbouring days. */
export const GET = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    return tierDay(new URL(req.url).searchParams.get("date"));
  });
