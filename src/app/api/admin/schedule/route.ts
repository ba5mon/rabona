import { removeAnswers } from "@/server/ai-check";
import { addAnswers } from "@/server/harvest";
import { handle, requireAdmin } from "@/server/http";
import { adminSchedule } from "@/server/schedule-admin";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => { await requireAdmin(); return { days: await adminSchedule() }; });
/**
 * POST { id, answers: string[] }: add accepted answers to a question and re-mark answers already given.
 * POST { id, remove: string[] }: remove accepted answers that are wrong (points already given are kept).
 */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    if (Array.isArray(b?.remove)) return removeAnswers(b?.id, b.remove);
    return addAnswers(String(b?.id ?? ""), b?.answers);
  });
