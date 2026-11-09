import { handle, playerId } from "@/server/http";
import { nominees } from "@/server/awards";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  handle(async () => nominees(await playerId(), new URL(req.url).searchParams.get("kind")));
