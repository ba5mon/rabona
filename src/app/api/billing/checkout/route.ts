import { createCheckout } from "@/server/billing";
import { handle, signedInPlayerId } from "@/server/http";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handle(async () => createCheckout(await signedInPlayerId(), new URL(req.url).origin));
