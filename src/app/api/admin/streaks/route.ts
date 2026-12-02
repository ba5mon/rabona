import { handle, requireAdmin } from "@/server/http";
import { findPlayers, setStreakCredits } from "@/server/streak-credits";

export const dynamic = "force-dynamic";

/** Find players by name or email: ?q=… */
export const GET = (req: Request) =>
  handle(async () => { await requireAdmin(); return { players: await findPlayers(new URL(req.url).searchParams.get("q")) }; });
/** Credit days to a player's streak: { playerId, dates: ["YYYY-MM-DD"], remove?: true }. */
export const POST = (req: Request) =>
  handle(async () => { await requireAdmin(); return { player: await setStreakCredits(await req.json().catch(() => ({}))) }; });
