import { NextResponse, type NextRequest } from "next/server";

export const PLAYER_COOKIE = "rb_pid";

/** Anonymous identity: every visitor gets a random, httpOnly player id. No account required. */
export function middleware(req: NextRequest) {
  if (req.cookies.get(PLAYER_COOKIE)?.value) return NextResponse.next();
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
