import { handle, playerId } from "@/server/http";
import { sendTest } from "@/server/push";

export const dynamic = "force-dynamic";
export const POST = () => handle(async () => sendTest(await playerId()));
