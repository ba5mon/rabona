import { handle, requireAdmin } from "@/server/http";
import { createVouchers, listVouchers, revokeVoucher } from "@/server/vouchers";

export const dynamic = "force-dynamic";
const body = (req: Request) => req.json().catch(() => ({}));

export const GET = () => handle(async () => { await requireAdmin(); return { vouchers: await listVouchers() }; });
/** Create codes: { count, days, expiresAt?, note? }. */
export const POST = (req: Request) =>
  handle(async () => { const admin = await requireAdmin(); return { created: await createVouchers(admin.email, await body(req)) }; });
/** Revoke an unused code: { code }. */
export const DELETE = (req: Request) =>
  handle(async () => { await requireAdmin(); return revokeVoucher((await body(req))?.code); });
