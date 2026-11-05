"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";

/**
 * Google AdSense (Auto ads: where ads appear is set in the AdSense dashboard, not here).
 * Off until NEXT_PUBLIC_ADSENSE_CLIENT ("ca-pub-…") is set. The script is loaded only for players without
 * Unlimited (subscription, Founder's Pass or voucher), once their account has loaded, and never on admin pages.
 * Consent for players in the EEA, UK and Switzerland is asked by Google's own consent message, which this same
 * script shows when it is turned on in AdSense → Privacy & messaging.
 * Added as a plain <script> (next/script adds a data-nscript attribute that AdSense warns about). Once loaded it
 * stays for the visit; a player who buys Unlimited stops seeing ads from the next page load.
 */
const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const SCRIPT_ID = "adsense";

export function Ads() {
  const { data } = useAccount();
  const path = usePathname();
  const show = !!ADSENSE_CLIENT && !!data && !path.startsWith("/admin")
    && !(data.subscription?.active || data.lifetime || data.voucherUntil);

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
