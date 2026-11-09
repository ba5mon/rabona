import { aiCheckQuestion } from "@/server/ai-check";
import { handle, requireAdmin } from "@/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // a check with web searches can take a couple of minutes
/** POST { id }: Claude fact-checks the question's accepted answers (nothing is changed). */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const b = await req.json().catch(() => ({}));
    return aiCheckQuestion(b?.id);
  });
