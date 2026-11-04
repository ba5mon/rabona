import { NextResponse, type NextRequest } from "next/server";

/**
 * Pre-launch gate. With COMING_SOON=on, visitors only see /coming-soon (plus the legal pages, which
 * Paddle's reviewers read, and the giveaway rules linked from Instagram). Whoever opens any page with ?preview=<PREVIEW_KEY> gets a cookie that lets
 * them use the whole site; ?preview=off drops it again.
 */
export const COMING_SOON_PATH = "/coming-soon";
const PREVIEW_COOKIE = "rb_preview";
const OPEN_PAGES = [COMING_SOON_PATH, "/privacy", "/terms", "/refunds", "/giveaway"];
// Machine-to-machine routes keep working while the game is closed.
const OPEN_API = ["/api/health", "/api/billing/webhook", "/api/cron/", "/api/auth/", "/api/move", "/api/instagram/"];

const gateOn = () => ["on", "1", "true"].includes((process.env.COMING_SOON || "").toLowerCase());

export function gate(req: NextRequest): NextResponse | null {
  if (!gateOn()) return null;
  const { pathname, searchParams } = req.nextUrl;
  const key = process.env.PREVIEW_KEY || "";

  const asked = searchParams.get("preview");
  if (asked !== null) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("preview");
    const ok = !!key && asked === key;
    if (ok && url.pathname === COMING_SOON_PATH) url.pathname = "/";
    const res = NextResponse.redirect(url, 307);
    res.headers.set("Cache-Control", "no-store");
    if (ok) {
      res.cookies.set(PREVIEW_COOKIE, key, {
        httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60, secure: process.env.NODE_ENV === "production",
      });
    } else if (asked === "off") res.cookies.delete(PREVIEW_COOKIE);
    return res;
  }

  if (key && req.cookies.get(PREVIEW_COOKIE)?.value === key) return null;
  if (pathname.startsWith("/api/")) {
    if (OPEN_API.some((p) => pathname.startsWith(p))) return null;
    return NextResponse.json({ error: "RABONA is coming soon." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (OPEN_PAGES.includes(pathname) || /\.[a-z0-9]+$/i.test(pathname)) return null; // pages and public files (icons)
  const url = req.nextUrl.clone();
  url.pathname = COMING_SOON_PATH;
  url.search = "";
  const res = NextResponse.redirect(url, 307);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
