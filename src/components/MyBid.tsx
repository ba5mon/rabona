"use client";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";
import { ADSENSE_SLOT, AdSenseUnit } from "@/components/Ads";

/**
 * MyBid ads (replaced Adsterra on 2 Dec 2026), at the end of every page from <SiteAds /> in Shell.tsx, never over a game:
 * - a 300×250 banner on every page, below the game on the game screens;
 * - a 300×100 banner, pinned to the bottom of the screen on phones outside the games (Shell.tsx pads the page for it),
 *   at the end of the page from lg up and on the game screens.
 * Shown only to players without Unlimited, once their account has loaded, never on admin pages.
 * NEXT_PUBLIC_MYBID=off turns them off (read at build time).
 * Banner IDs (and the site ID in public/ad-frame.html) are public ad IDs from the MyBid dashboard, not secrets.
 *
 * Every banner runs in its own sandboxed frame (public/ad-frame.html?b=<id>, a real URL so MyBid sees the page and
 * domain). On 2 Dec 2026 an Adsterra ad running in our page redirected a player's whole tab to an SMS scam
 * (brainpulse.site). The sandbox allows scripts and new tabs (tapping an ad still opens the advertiser) but not top
 * navigation. MyBid draws each ad in its own nested frame from its ad server (cross-origin); nested frames inherit the
 * sandbox, so an advertiser's ad can't redirect the RABONA tab or touch the page.
 * allow-same-origin is needed: without it the nested ad frame has no storage and stays empty (tested 2 Dec 2026). The
 * trade-off: MyBid's own loader script, which runs in ad-frame.html on our origin, could reach the parent page; that is
 * the same trust as installing MyBid normally. A separate origin (e.g. ads.playrabona.app) would remove it.
 */
const BANNER_300x250 = "2032864";
const BANNER_300x100 = "2032863";
const OFF = process.env.NEXT_PUBLIC_MYBID === "off";

function useShowAds() {
  const { data } = useAccount();
  const path = usePathname();
  return !OFF && !!data && !path.startsWith("/admin") && !hasUnlimited(data);
}

const SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

const Label = () => <p className="mb-1 text-center text-[10px] uppercase tracking-[.2em] text-dim">Ad</p>;

function Frame({ bannerId, w, h }: { bannerId: string; w: number; h: number }) {
  return (
    <iframe title="Advertisement" sandbox={SANDBOX} src={`/ad-frame.html?b=${bannerId}`} scrolling="no" width={w} height={h}
      className="mx-auto block max-w-full overflow-hidden border-0" style={{ width: w, height: h }} />
  );
}

/** 300×250 banner, in a fixed frame (nothing on the page moves when the ad arrives). */
export function Banner300x250({ className = "" }: { className?: string }) {
  if (!useShowAds()) return null;
  return (
    <aside aria-label="Advertisement" className={`mx-auto w-[300px] max-w-full ${className}`}>
      <Label />
      <Frame bannerId={BANNER_300x250} w={300} h={250} />
    </aside>
  );
}

/**
 * 300×100 banner. sticky: on phones (below lg) it is pinned to the bottom of the screen; from lg up it sits at the end
 * of the page. Sticky only outside the game screens, so it never covers a game or its keyboard.
 */
export function Banner300x100({ className = "", sticky = false }: { className?: string; sticky?: boolean }) {
  if (!useShowAds()) return null;
  return (
    <aside aria-label="Advertisement"
      className={sticky
        ? `fixed inset-x-0 bottom-0 z-40 border-t-4 border-edge bg-[#0d0a24] pt-1 lg:static lg:border-0 lg:bg-transparent lg:pt-0 ${className}`
        : `mx-auto w-[300px] max-w-full ${className}`}
      style={sticky ? { paddingBottom: "max(4px, env(safe-area-inset-bottom))" } : undefined}>
      <div className={sticky ? "hidden lg:block" : ""}><Label /></div>
      <Frame bannerId={BANNER_300x100} w={300} h={100} />
    </aside>
  );
}

/**
 * The ad block at the end of every page. Keyed by path, so each page gets fresh ads.
 * Once NEXT_PUBLIC_ADSENSE_SLOT is set (after AdSense approves the site), Google's in-page unit replaces both MyBid
 * banners; the bottom anchor then comes from AdSense Auto ads (turn on "Anchor ads" in the AdSense dashboard).
 */
export function SiteAds({ inGame }: { inGame: boolean }) {
  const path = usePathname();
  if (ADSENSE_SLOT) return <div key={path} className="mt-10"><AdSenseUnit /></div>;
  return (
    <div key={path} className="mt-10 space-y-6">
      <Banner300x250 />
      <Banner300x100 sticky={!inGame} />
    </div>
  );
}
