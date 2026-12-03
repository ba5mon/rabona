import { handle, requireAdmin } from "@/server/http";
import { packBoard } from "@/server/pack";

export const dynamic = "force-dynamic";
/** Admin: the best packs so far, or ?code=PK-… to check the pack behind a screenshot. */
export const GET = (req: Request) =>
  handle(async () => { await requireAdmin(); return packBoard(new URL(req.url).searchParams.get("code")); });
