import { handle, requireAdmin } from "@/server/http";
import { questionTiers, setTier } from "@/server/tier-admin";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, ctx: Ctx) =>
  handle(async () => {
    await requireAdmin();
    return questionTiers((await ctx.params).id);
  });

/** Body: { key, tier } — tier null clears the correction. */
export const POST = (req: Request, ctx: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    return setTier((await ctx.params).id, body?.key, body?.tier ?? null);
  });
