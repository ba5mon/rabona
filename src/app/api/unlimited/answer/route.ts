import { handle, signedInPlayerId } from "@/server/http";
import { unlimitedAnswer } from "@/server/unlimited";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    const confirm = typeof body?.confirm === "boolean" || Number.isInteger(body?.confirm) ? body.confirm : undefined;
    return unlimitedAnswer(await signedInPlayerId(), typeof body?.answer === "string" ? body.answer : "", confirm);
  });
