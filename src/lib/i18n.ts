/**
 * Languages. Strings are looked up by their English text in src/i18n/<lang>.json; anything missing shows in
 * English, so a new string never breaks a page. The choice is a cookie (rb_lang), set from the browser's language
 * on the first visit (middleware) and changed from the menu.
 */
export type Lang = "en" | "es" | "fr" | "ar" | "pt";
export const LANGS: { code: Lang; name: string; rtl?: boolean }[] = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "pt", name: "Português" },
  { code: "ar", name: "العربية", rtl: true },
];
export const LANG_COOKIE = "rb_lang";
/** Set by the middleware on a language link (?lang=ar): the link's own address, for its preview (og:url). */
export const LINK_HEADER = "x-rabona-lang-link";
export const isLang = (s: unknown): s is Lang => typeof s === "string" && LANGS.some((l) => l.code === s);
export const isRtl = (l: Lang) => !!LANGS.find((x) => x.code === l)?.rtl;

/** The best supported language from an Accept-Language header ("fr-CA,fr;q=0.9,en;q=0.8" → "fr"). */
export function fromAcceptLanguage(header: string | null | undefined): Lang {
  const prefs = (header ?? "").split(",").map((part) => {
    const [tag, q] = part.trim().split(";q=");
    return { code: tag.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 };
  }).sort((a, b) => b.q - a.q);
  return prefs.find((p) => isLang(p.code))?.code as Lang | undefined ?? "en";
}

export type Dict = Record<string, string>;

/** `t("Hello {name}", { name })`: the translation (or the English) with {placeholders} filled in. */
export function translate(dict: Dict | null, s: string, vars?: Record<string, string | number>): string {
  let out = dict?.[s] ?? s;
  // text with spaces around it (" plus a bonus") is looked up without them and keeps them
  if (dict && out === s && s.trim() !== s) {
    const core = s.trim(), hit = dict[core];
    if (hit) out = s.slice(0, s.indexOf(core)) + hit + s.slice(s.indexOf(core) + core.length);
  }
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** Locale for dates and numbers in each language. */
export const LOCALE: Record<Lang, string> = { en: "en-GB", es: "es-ES", fr: "fr-FR", pt: "pt-PT", ar: "ar-u-nu-latn" }; // Latin digits in Arabic

/** Table positions: 1ST · 1.º · 1ER · #1 */
export function ordinal(n: number, lang: Lang): string {
  if (lang === "es" || lang === "pt") return `${n}.º`;
  if (lang === "fr") return n === 1 ? "1ER" : `${n}E`;
  if (lang === "ar") return `#${n}`;
  return `${n}${n % 10 === 1 && n % 100 !== 11 ? "ST" : n % 10 === 2 && n % 100 !== 12 ? "ND" : n % 10 === 3 && n % 100 !== 13 ? "RD" : "TH"}`;
}
