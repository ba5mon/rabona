import { createCheckout } from "@/server/billing";
import { handle, publicOrigin, signedInPlayerId } from "@/server/http";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handle(async () => createCheckout(await signedInPlayerId(), publicOrigin(req)));
