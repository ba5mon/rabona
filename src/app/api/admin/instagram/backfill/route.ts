import { handle, requireAdmin } from "@/server/http";
import { replyToPast } from "@/server/instagram";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
/** Reply to a post's existing comments that nobody from our account has answered yet: { mediaId }. */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return replyToPast(b?.mediaId);
  });
