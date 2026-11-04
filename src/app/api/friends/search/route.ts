import { searchPlayers } from "@/server/friends";
import { handle, playerId } from "@/server/http";

export const dynamic = "force-dynamic";
/** GET ?q=name — up to 10 players whose name matches (no friend codes). */
export const GET = (req: Request) =>
  handle(async () => ({ players: await searchPlayers(await playerId(), new URL(req.url).searchParams.get("q")) }));
