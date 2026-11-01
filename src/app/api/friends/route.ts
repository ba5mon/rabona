import { handle, playerId } from "@/server/http";
import { addFriend, removeFriend } from "@/server/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => addFriend(await playerId(), (await req.json().catch(() => ({})))?.code));
export const DELETE = (req: Request) =>
  handle(async () => removeFriend(await playerId(), (await req.json().catch(() => ({})))?.id));
