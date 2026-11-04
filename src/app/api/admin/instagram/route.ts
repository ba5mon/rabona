import { handle, requireAdmin } from "@/server/http";
import { adminState, linkPost, setPaused } from "@/server/instagram";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => { await requireAdmin(); return adminState(); });
/** Link a post to a question (or unlink with questionId null): { mediaId, questionId, enabled, caption, permalink }. */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return linkPost(b?.mediaId, b?.questionId, b?.enabled, b?.caption, b?.permalink);
  });
/** Pause or resume every auto-reply: { paused }. */
export const PATCH = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return setPaused(b?.paused);
  });
