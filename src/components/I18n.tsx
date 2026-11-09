"use client";
import { createContext, useCallback, useContext } from "react";
import { LANG_COOKIE, LOCALE, translate, type Dict, type Lang } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; dict: Dict | null }>({ lang: "en", dict: null });

/** Given the language and its dictionary by the root layout (read from the cookie on the server). */
export function I18nProvider({ lang, dict, children }: { lang: Lang; dict: Dict | null; children: React.ReactNode }) {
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
  window.location.reload();
}
