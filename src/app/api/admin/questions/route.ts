import { listGenerated } from "@/server/harvest";
import { handle, requireAdmin } from "@/server/http";

export const dynamic = "force-dynamic";
export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return { questions: await listGenerated() };
  });
