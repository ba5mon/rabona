import { handle, publicOrigin, requireAdmin } from "@/server/http";
import { partnerReport } from "@/server/partners";

export const dynamic = "force-dynamic";
/** Each partner's link, players brought in, subscribers and payments (src/lib/partners.ts). Admins only. */
export const GET = (req: Request) => handle(async () => { await requireAdmin(); return { partners: await partnerReport(publicOrigin(req)) }; });
