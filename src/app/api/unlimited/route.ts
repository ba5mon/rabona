import { handle, playerId } from "@/server/http";
import { unlimitedInfo } from "@/server/unlimited";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => unlimitedInfo(await playerId()));
