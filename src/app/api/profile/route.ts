import { cookies } from "next/headers";
import { PLAYER_COOKIE } from "@/server/accounts";
import { handle, playerId } from "@/server/http";
import { deleteAccount, profile, updateProfile } from "@/server/service";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => profile(await playerId()));
export const PATCH = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return updateProfile(await playerId(), body?.name, body?.avatar);
  });
/** Delete this player for good (body: { confirm: "DELETE" }). The client signs out afterwards. */
export const DELETE = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    const out = await deleteAccount(await playerId(), body?.confirm);
    (await cookies()).delete(PLAYER_COOKIE);
    return out;
  });
