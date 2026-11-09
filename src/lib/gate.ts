import { NextResponse, type NextRequest } from "next/server";

/**
 * Pre-launch gate. With COMING_SOON=on, visitors only see /coming-soon (plus the legal pages, which
 * Paddle's reviewers read, and the giveaway rules linked from Instagram). Whoever opens any page with ?preview=<PREVIEW_KEY> gets a cookie that lets
 * them use the whole site; ?preview=off drops it again.
 */
export const COMING_SOON_PATH = "/coming-soon";
/**
 * "We're updating" page: the same gate, for a release the owner wants to test on the live site before players see
 * it. It's ON unless UPDATING=off is set on Render (so a release that ships it is closed from its first second);
 * COMING_SOON=on takes precedence. Players' games, streaks and coins are untouched; the daily game just can't be
 * played while it's on (a day missed during it breaks streaks, so keep it short).
 */
export const UPDATING_PATH = "/updating";
const PREVIEW_COOKIE = "rb_preview";
const OPEN_PAGES = [COMING_SOON_PATH, UPDATING_PATH, "/privacy", "/terms", "/refunds", "/giveaway"];
// Machine-to-machine routes keep working while the game is closed.
const OPEN_API = ["/api/health", "/api/billing/webhook", "/api/cron/", "/api/auth/", "/api/move", "/api/instagram/"];

const comingSoon = () => ["on", "1", "true"].includes((process.env.COMING_SOON || "").toLowerCase());
const updating = () => !["off", "0", "false"].includes((process.env.UPDATING || "").toLowerCase());
/** Which closed page visitors see, or null when the site is open. */
function closedPage(): string | null {
  return comingSoon() ? COMING_SOON_PATH : updating() ? UPDATING_PATH : null;
}

export function gate(req: NextRequest): NextResponse | null {
  const page = closedPage();
  if (!page) return null;
  const { pathname, searchParams } = req.nextUrl;
  const key = process.env.PREVIEW_KEY || "";

  const asked = searchParams.get("preview");
  if (asked !== null) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("preview");
    const ok = !!key && asked === key;
    if (ok && (url.pathname === COMING_SOON_PATH || url.pathname === UPDATING_PATH)) url.pathname = "/";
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
    const msg = page === UPDATING_PATH ? "RABONA is being updated. Back very soon!" : "RABONA is coming soon.";
    return NextResponse.json({ error: msg }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (OPEN_PAGES.includes(pathname) || /\.[a-z0-9]+$/i.test(pathname)) return null; // pages and public files (icons)
  const url = req.nextUrl.clone();
  url.pathname = page;
  url.search = "";
  const res = NextResponse.redirect(url, 307);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
