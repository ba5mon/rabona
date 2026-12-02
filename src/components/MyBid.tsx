"use client";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";

/**
 * MyBid ads (replaced Adsterra on 2 Dec 2026), at the end of every page from <SiteAds /> in Shell.tsx, never over a game:
 * - a 300×250 banner on every page, below the game on the game screens;
 * - a 300×100 banner, pinned to the bottom of the screen on phones outside the games (Shell.tsx pads the page for it),
 *   at the end of the page from lg up and on the game screens.
 * Shown only to players without Unlimited, once their account has loaded, never on admin pages.
 * NEXT_PUBLIC_MYBID=off turns them off (read at build time).
 * Site ID and banner IDs are public ad IDs from the MyBid dashboard, not secrets.
 *
 * Every banner runs in its own sandboxed frame: on 2 Dec 2026 an Adsterra ad running in our page redirected a player's
 * whole tab to an SMS scam (brainpulse.site). The sandbox allows scripts and new tabs (tapping an ad still opens the
 * advertiser) but not top navigation, so no ad can send the RABONA tab anywhere. No allow-same-origin: with srcdoc that
 * would give the frame our origin, and it could lift its own sandbox. Any MyBid "In-page" format stays inside its frame.
 */
const SITE_ID = "474746";
const BANNER_300x250 = "2032864";
const BANNER_300x100 = "2032863";
const OFF = process.env.NEXT_PUBLIC_MYBID === "off";

function useShowAds() {
  const { data } = useAccount();
  const path = usePathname();
  return !OFF && !!data && !path.startsWith("/admin") && !hasUnlimited(data);
}

const SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";
// color-scheme matches the site's (dark): when a frame's scheme differs from the page's, the browser paints it white.
const BASE_CSS = "html,body{margin:0;padding:0;background:transparent;color-scheme:dark;overflow:hidden;display:flex;justify-content:center}";

/**
 * Runs first in every ad frame. Without allow-same-origin the frame has no storage, so localStorage, sessionStorage and
 * document.cookie throw a SecurityError and ad scripts give up. This puts in-memory versions in their place, kept only
 * while the frame is open.
 */
const STORAGE_SHIM = `<script>(function(){function mem(){var d={};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v)},removeItem:function(k){delete d[String(k)]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].getItem("x")}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true})}catch(e2){}}});try{document.cookie}catch(e){var jar={};try{Object.defineProperty(document,"cookie",{configurable:true,get:function(){return Object.keys(jar).map(function(k){return k+"="+jar[k]}).join("; ")},set:function(v){var p=String(v).split(";")[0],i=p.indexOf("=");if(i>0)jar[p.slice(0,i).trim()]=p.slice(i+1).trim()}})}catch(e2){}}})()<\/script>`;

/** The frame's page: dark scheme, the storage shim, MyBid's site script, and the banner's slot. */
function adDoc(bannerId: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><base target="_blank"><style>${BASE_CSS}</style>${STORAGE_SHIM}<script async src="https://js.mbidadm.com/static/scripts.js" data-admpid="${SITE_ID}"><\/script></head><body><div data-banner-id="${bannerId}"></div></body></html>`;
}

const Label = () => <p className="mb-1 text-center text-[10px] uppercase tracking-[.2em] text-dim">Ad</p>;

function Frame({ bannerId, w, h }: { bannerId: string; w: number; h: number }) {
  return (
    <iframe title="Advertisement" sandbox={SANDBOX} srcDoc={adDoc(bannerId)} scrolling="no" width={w} height={h}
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

/** The ad block at the end of every page. Keyed by path, so each page gets fresh ads. */
export function SiteAds({ inGame }: { inGame: boolean }) {
  const path = usePathname();
  return (
    <div key={path} className="mt-10 space-y-6">
      <Banner300x250 />
      <Banner300x100 sticky={!inGame} />
    </div>
  );
}
