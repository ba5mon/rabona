"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { hasUnlimited } from "@/lib/support";

/**
 * Google AdSense (Auto ads: where ads appear is set in the AdSense dashboard, not here).
 * Off until NEXT_PUBLIC_ADSENSE_CLIENT ("ca-pub-…") is set. The script is loaded only for players without
 * Unlimited (subscription, Founder's Pass or voucher), once their account has loaded, and never on admin pages.
 * Consent is handled by Clickio Consent (CMP), loaded first in <head> by app/layout.tsx with Google Consent Mode
 * defaults set to denied until the visitor chooses.
 * Added as a plain <script> (next/script adds a data-nscript attribute that AdSense warns about). Once loaded it
 * stays for the visit; a player who buys Unlimited stops seeing ads from the next page load.
 */
const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const SCRIPT_ID = "adsense";

/** Slot ID of the in-page 300×250 unit (AdSense → Ads → By ad unit → Display ads). Unset: no in-page unit, Auto ads only. */
export const ADSENSE_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT;

function useShowAdSense() {
  const { data } = useAccount();
  const path = usePathname();
  return !!ADSENSE_CLIENT && !!data && !path.startsWith("/admin") && !hasUnlimited(data);
}

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

/**
 * An in-page AdSense 300×250 unit. It sits directly in the page, not in a frame: AdSense forbids
 * its ads inside a frame, and Google already puts each ad in its own cross-origin frame. Fixed size, so nothing on the
 * page moves when the ad arrives. Render it with a key per page so every page asks for a fresh ad.
 */
export function AdSenseUnit({ className = "" }: { className?: string }) {
  const show = useShowAdSense() && !!ADSENSE_SLOT;
  const pushed = useRef(false);

  useEffect(() => {
    if (!show || pushed.current) return;
    pushed.current = true;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* ad blocker or no fill: leave it empty */ }
  }, [show]);

  if (!show) return null;
  return (
    <aside aria-label="Advertisement" className={`mx-auto w-[300px] max-w-full ${className}`}>
      <p className="mb-1 text-center text-[10px] uppercase tracking-[.2em] text-dim">Ad</p>
      <ins className="adsbygoogle" style={{ display: "inline-block", width: 300, height: 250 }}
        data-ad-client={ADSENSE_CLIENT} data-ad-slot={ADSENSE_SLOT} />
    </aside>
  );
}

export function Ads() {
  const show = useShowAdSense();

  useEffect(() => {
    if (!show || document.getElementById(SCRIPT_ID)) return;
    const s = document.createElement("script");
    s.id = SCRIPT_ID;
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
    document.head.appendChild(s);
  }, [show]);

  return null;
}

/**
 * The ad block at the end of every page (from Shell.tsx), never over a game. Google AdSense only: MyBid was removed on
 * 2 Dec 2026 (and Adsterra before it, after one of its ads redirected a player to an SMS scam). Keyed by path, so each
 * page asks for a fresh ad. The bottom anchor comes from AdSense Auto ads (dashboard setting), not from here.
 */
export function SiteAds() {
  const path = usePathname();
  if (!ADSENSE_SLOT) return null;
  return <div key={path} className="mt-10"><AdSenseUnit /></div>;
}
