import { handle, requireAdmin } from "@/server/http";
import { acceptMiss, commonMisses, dismissMiss } from "@/server/misses";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => { await requireAdmin(); return { misses: await commonMisses() }; });
/** POST { action: "accept", questionId, typed, answer } or { action: "dismiss", questionId, norm }. */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return b?.action === "dismiss" ? dismissMiss(b?.questionId, b?.norm) : acceptMiss(b?.questionId, b?.typed, b?.answer);
  });
