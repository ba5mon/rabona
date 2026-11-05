import { handle, requireAdmin } from "@/server/http";
import { listReports, setReportStatus } from "@/server/reports";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => { await requireAdmin(); return { reports: await listReports() }; });
/** PATCH { id, resolved } */
export const PATCH = (req: Request) =>
  handle(async () => {
    const admin = await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return setReportStatus(b?.id, b?.resolved, admin.email);
  });
