"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";

/**
 * Adsterra ad units, on every page (from <SiteAds /> in Shell.tsx, at the end of the page content), never over a game:
 * - <Banner320 />: a 320×50 banner on every page, under the game on the game screens.
 * - <NativeAd />: the Native Banner on every page except the game screens.
 * - <PopAd />: the popup (pop-under, opens an ad tab on a click), only on pages outside the game screens: a tap
 *   in a game must never open a tab. Once loaded it listens for clicks for the rest of the visit, so if a player
 *   then goes into a game, that page is loaded fresh (which drops the script).
 * Social Bar and Smartlink are deliberately not used.
 * Like AdSense (components/Ads.tsx): shown only to players without Unlimited, once their account has loaded, never on
 * admin pages. NEXT_PUBLIC_ADSTERRA=off turns both off (read at build time).
 * The keys are public ad-unit IDs from the Adsterra dashboard, not secrets.
 */
const HOST = "https://bauval.org";
const NATIVE_KEY = "08f3e2c9194a9c99263c112037f5301f";
const BANNER_KEY = "038cad31b4f527b7bd98ccebe6845d55";
const POP_SRC = "https://abscloud.org/1/bbd40e6fb98d12dba63c79ab7375421d";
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
 */
export function Banner320({ className = "" }: { className?: string }) {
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
    <aside aria-label="Advertisement" className={`mx-auto w-[320px] max-w-full ${className}`}>
      <Label />
      <div ref={ref} className="h-[50px] w-[320px] max-w-full overflow-hidden" />
    </aside>
  );
}

/** The ad block at the end of every page. Keyed by path, so each page gets fresh ads. */
export function SiteAds({ inGame }: { inGame: boolean }) {
  const path = usePathname();
  return (
    <div key={path} className="mt-10 space-y-6">
      {!inGame && <NativeAd />}
      <Banner320 />
      <PopAd inGame={inGame} />
    </div>
  );
}

/** The popup (pop-under): loaded once per visit on a page outside the games; see the note at the top. */
function PopAd({ inGame }: { inGame: boolean }) {
  const show = useShowAds();
  useEffect(() => {
    const w = window as unknown as { __rbPop?: boolean };
    if (inGame) {
      if (w.__rbPop) window.location.reload(); // the URL is already the game's: load it again without the popup
      return;
    }
    if (!show || w.__rbPop) return;
    w.__rbPop = true;
    const s = document.createElement("script");
    s.setAttribute("data-cfasync", "false");
    s.src = POP_SRC;
    document.body.appendChild(s);
  }, [show, inGame]);
  return null;
}
