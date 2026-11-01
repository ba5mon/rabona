import { handle, playerId } from "@/server/http";
import { dailyInfo } from "@/server/service";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => dailyInfo(await playerId()));
