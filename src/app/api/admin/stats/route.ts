import { handle, requireAdmin } from "@/server/http";
import { adminStats } from "@/server/stats";

export const dynamic = "force-dynamic";
export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return adminStats();
  });
