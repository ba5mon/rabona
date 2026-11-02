import { runHarvest } from "@/server/harvest";
import { handle, requireAdmin } from "@/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
// "Fetch new questions now" on the admin page.
export const POST = () =>
  handle(async () => {
    await requireAdmin();
    return runHarvest({ limitNew: 6, limitRefresh: 4 });
  });
