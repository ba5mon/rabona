import { handle, requireAdmin } from "@/server/http";
import { previewReply } from "@/server/instagram";

export const dynamic = "force-dynamic";
/** Try a comment without Instagram: { questionId, comment } → what the bot would reply. */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return previewReply(b?.questionId, b?.comment);
  });
