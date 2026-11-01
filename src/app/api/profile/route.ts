import { handle, playerId } from "@/server/http";
import { profile, updateProfile } from "@/server/service";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => profile(await playerId()));
export const PATCH = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    return updateProfile(await playerId(), body?.name, body?.avatar);
  });
