import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, type Lang } from "@/lib/i18n";
import HAND from "./kb/question-text.json";
import { NO_REGION, REGION } from "./kb/countries";

const HAND_TEXT = HAND as Record<string, Partial<Record<Exclude<Lang, "en">, string>>>;

/**
 * Question text in the player's language. The Wikidata-built banks use three patterns ("played for both X and Y",
 * "a <country> international who has played for X", "a goalkeeper who has played for X"); those are translated,
 * with club names kept as they are and country names in the language. Hand-written questions are translated one by
 * one in kb/question-text.json (by question id).
 * Answers are never translated: names are checked the same in every language.
 */

/** The player's language, from the rb_lang cookie (English when unset). */
export async function requestLang(): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(c) ? c : "en";
}

const names = new Map<Lang, Intl.DisplayNames>();
function countryName(name: string, lang: Lang): string {
  const own = NO_REGION[name]?.[lang];
  if (own) return own;
  const code = REGION[name];
  if (!code) return name;
  try {
    let dn = names.get(lang);
    if (!dn) names.set(lang, (dn = new Intl.DisplayNames([lang], { type: "region" })));
    return dn.of(code) ?? name;
  } catch {
    return name;
  }
}

const BOTH = /^Name a player who has played for both (.+) and (.+)\.$/;
const INTL = /^Name an? (.+) international who has played for (.+)\.$/;
const GK = /^Name a goalkeeper who has played for (.+)\.$/;

const PATTERNS: Record<Exclude<Lang, "en">, { both: string; intl: string; gk: string }> = {
  es: { both: "Nombra a un jugador que haya jugado en {a} y en {b}.", intl: "Nombra a un internacional con la selección de {n} que haya jugado en {c}.", gk: "Nombra a un portero que haya jugado en {c}." },
  fr: { both: "Cite un joueur passé par {a} et par {b}.", intl: "Cite un international ({n}) passé par {c}.", gk: "Cite un gardien passé par {c}." },
  pt: { both: "Diga um jogador que jogou pelo {a} e pelo {b}.", intl: "Diga um jogador internacional ({n}) que jogou pelo {c}.", gk: "Diga um guarda-redes que jogou pelo {c}." },
  ar: { both: "اذكر لاعبا لعب لكل من {a} و{b}.", intl: "اذكر لاعبا دوليا مع منتخب {n} لعب لنادي {c}.", gk: "اذكر حارس مرمى لعب لنادي {c}." },
};
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w)\}/g, (_, k: string) => v[k] ?? "");

/** The question in the player's language when it follows a known pattern; otherwise unchanged (English). */
export function localizeQuestion(text: string, lang: Lang, id?: string): string {
  if (lang === "en") return text;
  const own = id ? HAND_TEXT[id]?.[lang] : undefined;
  if (own) return own;
  const p = PATTERNS[lang];
  let m = BOTH.exec(text);
  if (m) return fill(p.both, { a: m[1], b: m[2] });
  m = INTL.exec(text);
  if (m) return fill(p.intl, { n: countryName(m[1], lang), c: m[2] });
  m = GK.exec(text);
  if (m) return fill(p.gk, { c: m[1] });
  return text;
}
