import { NextResponse, type NextRequest } from "next/server";
import { gate } from "@/lib/gate";
import { canonicalOrigin, moveToken } from "@/lib/move";

export const PLAYER_COOKIE = "rb_pid";
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Visitors on the old Render address are sent to the site's own domain. API routes stay reachable there
 * (Paddle webhooks, the cron job, health checks and sign-in callbacks may still use that address).
 */
async function toCanonical(req: NextRequest): Promise<NextResponse | null> {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(":")[0];
  if (!host.endsWith(".onrender.com") || req.nextUrl.pathname.startsWith("/api/")) return null;
  const origin = canonicalOrigin();
  if (!origin) return null;
  const path = req.nextUrl.pathname + req.nextUrl.search;
  const pid = req.cookies.get(PLAYER_COOKIE)?.value;
  const token = pid && UUID.test(pid) ? await moveToken(pid) : null;
  if (!token) return NextResponse.redirect(`${origin}${path}`, 308);
  // Carry the guest's player across (cookies don't cross domains); temporary, since the token is per visit.
  const res = NextResponse.redirect(`${origin}/api/move?t=${encodeURIComponent(token)}&to=${encodeURIComponent(path)}`, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

/** Anonymous identity: every visitor gets a random, httpOnly player id. No account required. */
export async function middleware(req: NextRequest) {
  const moved = await toCanonical(req);
  if (moved) return moved;
  const closed = gate(req);
  if (closed) return closed;
  // /api/move sets the cookie itself; a fresh id here would race it.
  if (req.cookies.get(PLAYER_COOKIE)?.value || req.nextUrl.pathname === "/api/move") return NextResponse.next();
  const id = crypto.randomUUID();
  const headers = new Headers(req.headers);
  const existing = req.headers.get("cookie");
  headers.set("cookie", `${existing ? `${existing}; ` : ""}${PLAYER_COOKIE}=${id}`);
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(PLAYER_COOKIE, id, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 5,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
