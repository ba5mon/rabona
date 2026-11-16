"use client";
import { useEffect, useRef } from "react";

/**
 * Clickio's automatically updated cookie list (site 251247), for the Privacy Policy. Clickio's embed is a
 * <div class="clickio-cookie-list"> plus its script; the script is added on every mount (not once in the page
 * HTML) so the list also fills in when the page is reached by client-side navigation. English, like the legal pages.
 * Styling: .clickio-cookie-list in globals.css.
 */
const SRC = "https://clickiocdn.com/t/cookie-list/embed.js?site_id=251247&lang=en";

export function CookieList() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const s = document.createElement("script");
    s.async = true;
    s.src = SRC;
    el.after(s);
    return () => { s.remove(); el.replaceChildren(); };
  }, []);
  return <div ref={box} className="clickio-cookie-list" />;
}
