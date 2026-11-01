import { handle, playerId } from "@/server/http";
import { nextQuestion } from "@/server/service";

export const dynamic = "force-dynamic";
export const POST = () => handle(async () => nextQuestion(await playerId()));
