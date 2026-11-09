import { handle, playerId } from "@/server/http";
import { economy } from "@/server/economy";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => economy(await playerId()));
