"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";

/**
 * Adsterra ad units, never over a game:
 * - <StickyBanner />: a 320×50 banner pinned to the bottom of the screen on every page (from Shell.tsx).
 * - <NativeAd />: the Native Banner (a row of 4 small cards) at the end of every page, below the game on the game screens
 *   (from <SiteAds /> in components/Ads.tsx).
 * Back on 2 Dec 2026 at the owner's request, after a few hours off (an ad had redirected a player; see SANDBOX below).
 * Popunder (removed 30 Nov 2026 at the owner's request), Social Bar and Smartlink are not used.
 * Like AdSense (components/Ads.tsx): shown only to players without Unlimited, once their account has loaded, never on
 * admin pages. NEXT_PUBLIC_ADSTERRA=off turns both off (read at build time).
 * The keys are public ad-unit IDs from the Adsterra dashboard, not secrets.
 */
const HOST = "https://bauval.org";
const NATIVE_KEY = "08f3e2c9194a9c99263c112037f5301f";
// The 320×50 banner key (038cad31…) lives in public/ad-banner.html.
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
const BASE_CSS = "html,body{margin:0;padding:0;background:transparent;color-scheme:dark;overflow:hidden;font-family:system-ui,sans-serif;color:#fff6e3}";

/** The Native Banner's own layout, replaced by one row of 4 small cards (every ad stays visible; only sizes change). */
const NATIVE_CSS = `
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__stand { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 8px !important; width: 100% !important; height: auto !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__bn-container { width: auto !important; min-width: 0 !important; max-width: none !important; height: auto !important; padding: 0 !important; margin: 0 !important; flex: none !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__bn { width: 100% !important; height: auto !important; margin: 0 !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__link { width: 100% !important; height: 100% !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__img-container { width: 100% !important; height: auto !important; aspect-ratio: 1 / 1; overflow: hidden !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__img { width: 100% !important; height: 100% !important; background-size: cover !important; background-position: center !important; }
#container-08f3e2c9194a9c99263c112037f5301f .container-08f3e2c9194a9c99263c112037f5301f__title { font-size: 10px !important; line-height: 1.3 !important; height: auto !important; max-height: 2.6em !important; min-height: 0 !important; padding: 0 2px !important; margin: 4px 0 0 !important; box-sizing: content-box !important; display: -webkit-box !important; -webkit-line-clamp: 2 !important; -webkit-box-orient: vertical !important; overflow: hidden !important; white-space: normal !important; text-align: center !important; }`;

/**
 * Runs first in every ad frame. Without allow-same-origin the frame has no storage, so localStorage, sessionStorage and
 * document.cookie throw a SecurityError and Adsterra's banner script gives up (the empty 320×50, 2 Dec 2026). This puts
 * in-memory versions in their place, kept only while the frame is open.
 */
const STORAGE_SHIM = `<script>(function(){function mem(){var d={};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v)},removeItem:function(k){delete d[String(k)]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].getItem("x")}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true})}catch(e2){}}});try{document.cookie}catch(e){var jar={};try{Object.defineProperty(document,"cookie",{configurable:true,get:function(){return Object.keys(jar).map(function(k){return k+"="+jar[k]}).join("; ")},set:function(v){var p=String(v).split(";")[0],i=p.indexOf("=");if(i>0)jar[p.slice(0,i).trim()]=p.slice(i+1).trim()}})}catch(e2){}}})()<\/script>`;

/**
 * The frame's page: our CSS, the storage shim, the ad, and (native only) a script that reports the content height.
 * color-scheme matches the site's (dark): when a frame's scheme differs from the page's, the browser paints it white.
 */
function adDoc(body: string, css = "", reportHeight = false) {
  const report = reportHeight
    ? `<script>(function(){var last=-1;function s(){var h=document.body.scrollHeight;if(h!==last){last=h;parent.postMessage({rabonaAd:1,h:h},"*")}}new ResizeObserver(s).observe(document.body);setInterval(s,1000);s()})()<\/script>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><base target="_blank"><style>${BASE_CSS}${css}</style>${STORAGE_SHIM}</head><body>${body}${report}</body></html>`;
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
 * True while the player is typing (a text field has focus). On phones the keyboard then takes the bottom of the
 * screen and a pinned bar would sit on top of it, right over the answer box, so the bottom banner steps aside.
 */
function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
      if (el.tagName !== "INPUT") return false;
      return !["button", "checkbox", "radio", "range", "submit", "reset", "color", "file", "image"].includes((el as HTMLInputElement).type);
    };
    const on = () => setTyping(isField(document.activeElement));
    const off = () => setTimeout(on, 0); // focus has moved on by the next tick
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    on();
    return () => { document.removeEventListener("focusin", on); document.removeEventListener("focusout", off); };
  }, []);
  return typing;
}

/** Height the pinned bar takes: 4 px border + 4 px padding + the 50 px banner, plus the iPhone home-bar area. */
const BAR_H = "calc(58px + env(safe-area-inset-bottom))";

/**
 * The 320×50 banner pinned to the bottom of the screen, on every page (games included), on phones and computers
 * (owner's request, 2 Dec 2026). It never covers anything:
 * - A spacer of the same height ends the page, so the last thing on any page can always be scrolled above the bar.
 * - The bar is a fixed 320×50 sandboxed frame inside a thin strip: an ad can't grow, cover the screen or move the tab.
 *   The frame loads public/ad-banner.html; see BANNER for where from.
 * - It hides while the player types (the phone keyboard would push it over the answer box).
 * - The menu (z-50), the name prompt (z-60) and Keepy-Uppy in full screen (z-100) all sit above it (z-40).
 */
/**
 * Where the pinned banner's frame comes from. Adsterra's banner only fills when it runs with a real origin of its own
 * (owner's test, 2 Dec 2026: empty in our locked frame, an ad when public/ad-banner.html was opened on its own), and
 * the locked frame gives it none. So, once NEXT_PUBLIC_AD_BANNER_URL is set (read at build time; e.g.
 * https://ads.playrabona.app/ad-banner.html, a second custom domain on the same Render service, see middleware.ts),
 * the frame loads from that separate address and also gets allow-same-origin. That's safe only because the origin
 * differs from ours: the ad gets that subdomain's origin, can't read or script the RABONA page, and still can't
 * navigate the tab (no allow-top-navigation). Never give allow-same-origin to a frame on our own origin.
 * Unset (or not an https ads.* address): /ad-banner.html in the fully locked frame, as before.
 */
const BANNER = (() => {
  const raw = process.env.NEXT_PUBLIC_AD_BANNER_URL || "";
  try {
    const u = new URL(raw);
    // only an ads.* host (middleware.ts serves just this page there), never the site's own origin
    if (u.protocol === "https:" && u.hostname.startsWith("ads.")) return { src: u.href, sandbox: `${SANDBOX} allow-same-origin` };
  } catch {}
  return { src: "/ad-banner.html", sandbox: SANDBOX };
})();

export function StickyBanner() {
  const show = useShowAds();
  const typing = useTyping();
  const path = usePathname();
  if (!show) return null;
  return (
    <>
      <div aria-hidden style={{ height: BAR_H }} />
      <aside aria-label="Advertisement" hidden={typing}
        className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-edge bg-[#0d0a24] pt-1"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {/* keyed by path: each page asks for a fresh banner */}
        <iframe key={path} title="Advertisement" sandbox={BANNER.sandbox} src={BANNER.src} scrolling="no" width={320} height={50}
          className="mx-auto block h-[50px] w-[320px] max-w-full overflow-hidden border-0" />
      </aside>
    </>
  );
}
