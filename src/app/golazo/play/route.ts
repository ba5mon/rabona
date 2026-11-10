import { NextResponse } from "next/server";
import { golazoOpen, golazoPage } from "@/server/golazo";
import { isAdmin } from "@/server/http";

export const dynamic = "force-dynamic";
/** The game itself, full screen. Locked: admins only; everyone else goes back to the "coming soon" page. */
export async function GET(req: Request) {
  if (!golazoOpen() && !(await isAdmin())) return NextResponse.redirect(new URL("/golazo", req.url), 307);
  return new NextResponse(await golazoPage(), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
