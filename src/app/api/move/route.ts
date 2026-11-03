import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { PLAYER_COOKIE, setPlayerCookie } from "@/server/accounts";
import { read } from "@/server/store";
import { canonicalOrigin, readMoveToken, safePath } from "@/lib/move";

export const dynamic = "force-dynamic";

/**
 * Landing point of the redirect from the old Render address: adopts the guest player carried in the
 * signed token, unless this browser already has a player of its own here with real progress.
 */
export async function GET(req: NextRequest) {
  const to = safePath(req.nextUrl.searchParams.get("to"));
  const moved = await readMoveToken(req.nextUrl.searchParams.get("t"));
  if (moved) {
    const current = (await cookies()).get(PLAYER_COOKIE)?.value ?? null;
    const keepCurrent = current && current !== moved && (await read((db) => {
      const p = db.players[current];
      if (!p) return false;
      return !!p.account || !!p.subscription || !!p.nameChosen || Object.values(db.plays).some((day) => !!day[current]);
    }));
    if (!keepCurrent) await setPlayerCookie(moved);
  }
  const res = NextResponse.redirect(new URL(to, canonicalOrigin() ?? req.nextUrl.origin), 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
