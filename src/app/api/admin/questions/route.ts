import { listGenerated } from "@/server/harvest";
import { dailyStock } from "@/server/challenges";
import { handle, requireAdmin } from "@/server/http";
import { openReportCount } from "@/server/reports";

export const dynamic = "force-dynamic";
export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return { questions: await listGenerated(), stock: await dailyStock(), openReports: await openReportCount() };
  });
