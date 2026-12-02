"use client";
import { useEffect, useRef, useState } from "react";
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

/**
 * Every Adsterra unit runs inside its own sandboxed frame (2 Dec 2026): a bad ad redirected the whole tab to an SMS scam
 * (brainpulse.site), because Adsterra's script ran in our page. The sandbox allows scripts and new tabs (so tapping an ad
 * still opens the advertiser) but not top navigation, so an ad can no longer send the RABONA tab anywhere.
 * No allow-same-origin: with srcdoc that would give the frame our origin, and it could lift its own sandbox.
 */
const SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";
const BASE_CSS = "html,body{margin:0;padding:0;background:transparent;overflow:hidden;font-family:system-ui,sans-serif;color:#fff6e3}";

/** The Native Banner's own layout, replaced by one row of 4 small cards (every ad stays visible; only sizes change). */
const NATIVE_CSS = `
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__stand { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 8px !important; width: 100% !important; height: auto !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__bn-container { width: auto !important; min-width: 0 !important; max-width: none !important; height: auto !important; padding: 0 !important; margin: 0 !important; flex: none !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__bn { width: 100% !important; height: auto !important; margin: 0 !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__link { width: 100% !important; height: 100% !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__img-container { width: 100% !important; height: auto !important; aspect-ratio: 1 / 1; overflow: hidden !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__img { width: 100% !important; height: 100% !important; background-size: cover !important; background-position: center !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__title { font-size: 10px !important; line-height: 1.3 !important; height: auto !important; max-height: 2.6em !important; min-height: 0 !important; padding: 0 2px !important; margin: 4px 0 0 !important; box-sizing: content-box !important; display: -webkit-box !important; -webkit-line-clamp: 2 !important; -webkit-box-orient: vertical !important; overflow: hidden !important; white-space: normal !important; text-align: center !important; }`;

/** The frame's page: our CSS, the ad, and (native only) a small script that reports the content height to the parent. */
function adDoc(body: string, css = "", reportHeight = false) {
  const report = reportHeight
    ? `<script>(function(){var last=-1;function s(){var h=document.body.scrollHeight;if(h!==last){last=h;parent.postMessage({rabonaAd:1,h:h},"*")}}new ResizeObserver(s).observe(document.body);setInterval(s,1000);s()})()<\/script>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>${BASE_CSS}${css}</style></head><body>${body}${report}</body></html>`;
}

/** Native Banner: Adsterra's script fills the container div with matching ad cards; the frame grows to fit them. */
export function NativeAd({ className = "" }: { className?: string }) {
  const show = useShowAds();
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!show) return;
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow || !e.data || e.data.rabonaAd !== 1) return;
      const v = Number(e.data.h);
      if (Number.isFinite(v)) setH(Math.min(Math.max(0, Math.round(v)), 600));
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [show]);
  if (!show) return null;
  const doc = adDoc(`<div id="container-${NATIVE_KEY}"></div><script async data-cfasync="false" src="${HOST}/21/${NATIVE_KEY}"><\/script>`, NATIVE_CSS, true);
  return (
    <aside aria-label="Advertisement" className={`mx-auto w-full max-w-2xl ${className}`}>
      {h > 0 && <Label />}
      <iframe ref={ref} title="Advertisement" sandbox={SANDBOX} srcDoc={doc} scrolling="no"
        className="block w-full border-0" style={{ height: h }} />
    </aside>
  );
}

/**
 * 320×50 banner, in a fixed 320×50 frame (nothing on the page moves when the ad arrives). Adsterra's script reads
 * atOptions and puts its ad frame next to its own <script> tag, inside our sandboxed frame.
 * sticky: on phones (below lg) it is pinned to the bottom of the screen; from lg up it sits at the end of the page.
 * Used only outside the game screens, so it never covers a game or its keyboard (Shell.tsx pads the page for it).
 */
export function Banner320({ className = "", sticky = false }: { className?: string; sticky?: boolean }) {
  const show = useShowAds();
  if (!show) return null;
  const opts = JSON.stringify({ key: BANNER_KEY, format: "iframe", height: 50, width: 320, params: {} });
  const doc = adDoc(`<script>atOptions=${opts}<\/script><script data-cfasync="false" src="${HOST}/22/${BANNER_KEY}"><\/script>`);
  return (
    <aside aria-label="Advertisement"
      className={sticky
        ? `fixed inset-x-0 bottom-0 z-40 border-t-4 border-edge bg-[#0d0a24] pt-1 lg:static lg:border-0 lg:bg-transparent lg:pt-0 ${className}`
        : `mx-auto w-[320px] max-w-full ${className}`}
      style={sticky ? { paddingBottom: "max(4px, env(safe-area-inset-bottom))" } : undefined}>
      <div className={sticky ? "hidden lg:block" : ""}><Label /></div>
      <iframe title="Advertisement" sandbox={SANDBOX} srcDoc={doc} scrolling="no" width={320} height={50}
        className="mx-auto block h-[50px] w-[320px] max-w-full overflow-hidden border-0" />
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
