import { handleWebhook } from "@/server/billing";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";
// Paddle signs the raw body, so read it as text (no JSON parsing before verification).
export const POST = async (req: Request) => handle(async () => handleWebhook(await req.text(), req.headers.get("paddle-signature")));
