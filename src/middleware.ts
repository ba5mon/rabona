import { NextResponse, type NextRequest } from "next/server";
import { gate } from "@/lib/gate";
import { canonicalOrigin, moveToken } from "@/lib/move";
import { LANG_COOKIE, LINK_HEADER, fromAcceptLanguage, isLang } from "@/lib/i18n";
import { REF_COOKIE, REF_DAYS, partnerId } from "@/lib/partners";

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

/**
 * The ads subdomain (ads.playrabona.app, a second custom domain on the same service) serves only the pinned banner's
 * page (components/Adsterra.tsx, BANNER). Anything else asked there goes to the same path on the site's own domain,
 * and no player cookie is ever set on it.
 */
function adsHost(req: NextRequest): NextResponse | null {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(":")[0];
  if (!host.startsWith("ads.")) return null;
  if (req.nextUrl.pathname === "/ad-banner.html") return NextResponse.next();
  const origin = canonicalOrigin() ?? `https://${host.slice(4)}`;
  return NextResponse.redirect(`${origin}${req.nextUrl.pathname}${req.nextUrl.search}`, 308);
}

/** The request's cookie header with these values set (replacing any already there). */
function withCookies(header: string | null, set: Record<string, string>) {
  const kept = (header ?? "").split(";").map((c) => c.trim()).filter((c) => c && !(c.split("=")[0] in set));
  return [...kept, ...Object.entries(set).map(([k, v]) => `${k}=${v}`)].join("; ");
}

/** Anonymous identity: every visitor gets a random, httpOnly player id. No account required. */
export async function middleware(req: NextRequest) {
  const ads = adsHost(req);
  if (ads) return ads;
  const moved = await toCanonical(req);
  if (moved) return moved;
  const closed = gate(req);
  if (closed) return closed;
  // A language link (playrabona.app/?lang=ar, any page): that language from now on, and the link preview in it too
  // (WhatsApp, Instagram and co. fetch previews without cookies, so this request has to answer in that language).
  const asked = req.nextUrl.searchParams.get("lang");
  const linked = isLang(asked) ? asked : null;
  // Otherwise, on a first visit, the browser's language if it's one of ours (changed any time from the menu).
  const lang = linked ?? (isLang(req.cookies.get(LANG_COOKIE)?.value) ? null : fromAcceptLanguage(req.headers.get("accept-language")));
  // A partner link (?ref=cfcdr, any page): remembered for REF_DAYS, so a later purchase is theirs (src/lib/partners.ts).
  const ref = partnerId(req.nextUrl.searchParams.get("ref"));
  const withLang = (res: NextResponse) => {
    if (lang) res.cookies.set(LANG_COOKIE, lang, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    if (ref) res.cookies.set(REF_COOKIE, ref, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * REF_DAYS, secure: process.env.NODE_ENV === "production" });
    return res;
  };
  // /api/move sets the cookie itself; a fresh id here would race it.
  if (req.cookies.get(PLAYER_COOKIE)?.value || req.nextUrl.pathname === "/api/move") {
    if (!lang) return withLang(NextResponse.next());
    // the layout reads the cookie on this very request, so hand it the chosen language too
    const h = new Headers(req.headers);
    h.set("cookie", withCookies(req.headers.get("cookie"), { [LANG_COOKIE]: lang }));
    if (linked) h.set(LINK_HEADER, `${req.nextUrl.pathname}?lang=${linked}`);
    return withLang(NextResponse.next({ request: { headers: h } }));
  }
  const id = crypto.randomUUID();
  const headers = new Headers(req.headers);
  const existing = req.headers.get("cookie");
  headers.set("cookie", withCookies(existing, { [PLAYER_COOKIE]: id, ...(lang ? { [LANG_COOKIE]: lang } : {}) }));
  if (linked) headers.set(LINK_HEADER, `${req.nextUrl.pathname}?lang=${linked}`);
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(PLAYER_COOKIE, id, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 5,
    secure: process.env.NODE_ENV === "production",
  });
  return withLang(res);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
