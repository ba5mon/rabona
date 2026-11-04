import { handle, requireAdmin } from "@/server/http";
import { tierQuestions } from "@/server/tier-admin";

export const dynamic = "force-dynamic";
export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return { questions: await tierQuestions() };
  });
