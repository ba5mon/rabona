"use client";
import { createContext, useCallback, useContext, useEffect } from "react";
import { LANG_COOKIE, LOCALE, translate, type Dict, type Lang } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; dict: Dict | null }>({ lang: "en", dict: null });

/** Given the language and its dictionary by the root layout (read from the cookie on the server). */
export function I18nProvider({ lang, dict, children }: { lang: Lang; dict: Dict | null; children: React.ReactNode }) {
  // A language link (?lang=ar) or partner link (?ref=) has done its job once the page is open (the language is remembered in a cookie), so
  // take it out of the address: a reload, or switching language from the menu, shouldn't apply it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("lang") && !url.searchParams.has("ref")) return;
    const ref = url.searchParams.get("ref");
    // a partner link's visit counts here, in the browser (link previews and most bots never run this)
    if (ref) fetch("/api/partner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ref }) }).catch(() => {});
    url.searchParams.delete("lang");
    url.searchParams.delete("ref"); // a partner link (?ref=) is remembered in a cookie too
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  return <Ctx.Provider value={{ lang, dict }}>{children}</Ctx.Provider>;
}

/** `const t = useT(); t("Play today")` · `t("You're {rank} of {total}", { rank, total })` */
export function useT() {
  const { dict } = useContext(Ctx);
  return useCallback((s: string, vars?: Record<string, string | number>) => translate(dict, s, vars), [dict]);
}

export function useLang() {
  const { lang } = useContext(Ctx);
  return { lang, locale: LOCALE[lang] };
}

/** Switch language: saved in a cookie for a year, then the page reloads in it. */
export function setLanguage(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  // Reload without a language link's ?lang=, which would otherwise switch the site straight back (see middleware).
  const url = new URL(window.location.href);
  if (url.searchParams.has("lang")) { url.searchParams.delete("lang"); window.location.replace(url.toString()); }
  else window.location.reload();
}
