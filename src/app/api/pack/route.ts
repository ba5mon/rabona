import { handle, signedInPlayerId } from "@/server/http";
import { openPack, packState } from "@/server/pack";

export const dynamic = "force-dynamic";
/** The pack giveaway (src/server/pack.ts). GET: is it open, and your pack if you opened it. POST { ig? }: open your pack (signed in, once). */
export const GET = () => handle(() => packState());
export const POST = (req: Request) =>
  handle(async () => openPack(await signedInPlayerId(), (await req.json().catch(() => ({}))) as { ig?: unknown }));
