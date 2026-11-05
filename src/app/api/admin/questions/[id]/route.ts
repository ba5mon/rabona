import { editAnswers, reviewQuestion, type ReviewAction } from "@/server/harvest";
import { handle, requireAdmin } from "@/server/http";
import { GameError } from "@/server/service";

export const dynamic = "force-dynamic";
const ACTIONS: ReviewAction[] = ["approve", "reject", "approve-update", "reject-update"];

export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const admin = await requireAdmin();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    if (body?.action === "edit-answers") return editAnswers(id, body.answers, admin.email);
    if (!ACTIONS.includes(body?.action)) throw new GameError(400, "Unknown action.");
    return reviewQuestion(id, body.action, admin.email, { text: body.text, difficulty: body.difficulty });
  });
