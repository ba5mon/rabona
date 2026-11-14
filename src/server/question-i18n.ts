import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, type Lang } from "@/lib/i18n";
import HAND from "./kb/question-text.json";
import AR_NAMES from "./kb/arabic-names.json";
import { NO_REGION, REGION } from "./kb/countries";

const HAND_TEXT = HAND as Record<string, Partial<Record<Exclude<Lang, "en">, string>>>;

/**
 * Question text in the player's language. The Wikidata-built banks use three patterns ("played for both X and Y",
 * "a <country> international who has played for X", "a goalkeeper who has played for X"); those are translated,
 * with country names in the language. In Arabic, club, competition and award names are Arabic too (kb/arabic-names.json,
 * built by scripts/arabic-names.ts from Wikidata), so the whole question is Arabic; other languages keep club names. Hand-written questions are translated one by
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

const AR = AR_NAMES as { byQ: Record<string, string>; byName: Record<string, string> };
/** A club/competition name for the player's language: Arabic gets its Arabic name (by the English name, then by the
 *  question's Wikidata id at that position), the other languages keep the name as written. */
function club(name: string, lang: Lang, wikidataId?: string): string {
  if (lang !== "ar") return name;
  return AR.byName[name] ?? (wikidataId ? AR.byQ[wikidataId] : undefined) ?? name;
}

const BOTH = /^Name a player who has played for both (.+) and (.+)\.$/;
const INTL = /^Name an? (.+) international who has played for (.+)\.$/;
const GK = /^Name a goalkeeper who has played for (.+)\.$/;
// Patterns of harvested (Wikidata) questions; only Arabic translates them for now, the rest stay English.
const AWARD = /^Name a winner of the (.+)\.$/;
const COACH = /^Name someone who has been head coach of (.+) \(including caretaker spells\)\.$/;
const CHAMPS = /^Name a club that has won the (.+)\.$/;
const NATIONS = /^Name a country that has won the (.+)\.$/;
const AR_MORE = { award: "اذكر لاعبا فاز ب{x}.", coach: "اذكر مدربا تولى تدريب {c} (بما في ذلك الفترات المؤقتة).", champs: "اذكر ناديا فاز ب{x}.", nations: "اذكر منتخبا فاز ب{x}." };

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
  const q = id?.match(/Q\d+/g) ?? [];
  let m = BOTH.exec(text);
  if (m) return fill(p.both, { a: club(m[1], lang, q.at(-2)), b: club(m[2], lang, q.at(-1)) });
  m = INTL.exec(text);
  if (m) return fill(p.intl, { n: countryName(m[1], lang), c: club(m[2], lang, q.at(-1)) });
  m = GK.exec(text);
  if (m) return fill(p.gk, { c: club(m[1], lang, q.at(-1)) });
  if (lang === "ar") {
    if ((m = AWARD.exec(text))) return fill(AR_MORE.award, { x: club(m[1], lang, q.at(-1)) });
    if ((m = COACH.exec(text))) return fill(AR_MORE.coach, { c: club(m[1], lang, q.at(-1)) });
    if ((m = CHAMPS.exec(text))) return fill(AR_MORE.champs, { x: club(m[1], lang, q.at(-1)) });
    if ((m = NATIONS.exec(text))) return fill(AR_MORE.nations, { x: club(m[1], lang, q.at(-1)) });
  }
  return text;
}
