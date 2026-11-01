import { createPortal } from "@/server/billing";
import { handle, signedInPlayerId } from "@/server/http";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handle(async () => createPortal(await signedInPlayerId(), new URL(req.url).origin));
