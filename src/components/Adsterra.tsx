"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";

/**
 * Adsterra ad units, on every page (from <SiteAds /> in Shell.tsx, at the end of the page content), never over a game:
 * - <Banner320 />: a 320×50 banner on every page, under the game on the game screens.
 * - <NativeAd />: the Native Banner (a row of 4 small cards, see globals.css) on every page, below the game on the game screens.
 * Popunder (removed 30 Nov 2026 at the owner's request), Social Bar and Smartlink are not used.
 * Like AdSense (components/Ads.tsx): shown only to players without Unlimited, once their account has loaded, never on
 * admin pages. NEXT_PUBLIC_ADSTERRA=off turns both off (read at build time).
 * The keys are public ad-unit IDs from the Adsterra dashboard, not secrets.
 */
const HOST = "https://bauval.org";
const NATIVE_KEY = "08f3e2c9194a9c99263c112037f5301f";
const BANNER_KEY = "038cad31b4f527b7bd98ccebe6845d55";
const OFF = process.env.NEXT_PUBLIC_ADSTERRA === "off";

function useShowAds() {
  const { data } = useAccount();
  const path = usePathname();
  return !OFF && !!data && !path.startsWith("/admin") && !hasUnlimited(data);
}

const Label = () => <p className="mb-1 text-center text-[10px] uppercase tracking-[.2em] text-dim">Ad</p>;

/** Native Banner: Adsterra's script fills the container div with matching ad cards. */
export function NativeAd({ className = "" }: { className?: string }) {
  const show = useShowAds();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!show || !box) return;
    box.innerHTML = "";
    const c = document.createElement("div");
    c.id = `container-${NATIVE_KEY}`;
    box.appendChild(c);
    const s = document.createElement("script");
    s.async = true;
    s.setAttribute("data-cfasync", "false");
    s.src = `${HOST}/21/${NATIVE_KEY}`;
    box.appendChild(s);
    return () => { box.innerHTML = ""; };
  }, [show]);
  if (!show) return null;
  return (
    <aside aria-label="Advertisement" className={`mx-auto w-full max-w-2xl ${className}`}>
      <Label />
      <div ref={ref} />
    </aside>
  );
}

/**
 * 320×50 banner. Adsterra's script reads the global atOptions and puts its ad frame next to its own <script> tag,
 * so both are added inside a fixed 320×50 box (nothing on the page moves when the ad arrives). One per page, since
 * atOptions is global.
 * sticky: on phones (below lg) it is pinned to the bottom of the screen; from lg up it sits at the end of the page.
 * Used only outside the game screens, so it never covers a game or its keyboard (Shell.tsx pads the page for it).
 */
export function Banner320({ className = "", sticky = false }: { className?: string; sticky?: boolean }) {
  const show = useShowAds();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!show || !box) return;
    box.innerHTML = "";
    (window as unknown as { atOptions: object }).atOptions = { key: BANNER_KEY, format: "iframe", height: 50, width: 320, params: {} };
    const s = document.createElement("script");
    s.setAttribute("data-cfasync", "false");
    s.src = `${HOST}/22/${BANNER_KEY}`;
    box.appendChild(s);
    return () => { box.innerHTML = ""; };
  }, [show]);
  if (!show) return null;
  return (
    <aside aria-label="Advertisement"
      className={sticky
        ? `fixed inset-x-0 bottom-0 z-40 border-t-4 border-edge bg-[#0d0a24] pt-1 lg:static lg:border-0 lg:bg-transparent lg:pt-0 ${className}`
        : `mx-auto w-[320px] max-w-full ${className}`}
      style={sticky ? { paddingBottom: "max(4px, env(safe-area-inset-bottom))" } : undefined}>
      <div className={sticky ? "hidden lg:block" : ""}><Label /></div>
      <div ref={ref} className="mx-auto h-[50px] w-[320px] max-w-full overflow-hidden" />
    </aside>
  );
}

/** The ad block at the end of every page. Keyed by path, so each page gets fresh ads. */
export function SiteAds({ inGame }: { inGame: boolean }) {
  const path = usePathname();
  return (
    <div key={path} className="mt-10 space-y-6">
      <NativeAd />
      <Banner320 sticky={!inGame} />
    </div>
  );
}
