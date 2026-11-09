import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, type Lang } from "@/lib/i18n";

/**
 * Question text in the player's language. The Wikidata-built banks use three patterns ("played for both X and Y",
 * "a <country> international who has played for X", "a goalkeeper who has played for X"); those are translated,
 * with club names kept as they are and country names in the language. Hand-written questions stay in English.
 * Answers are never translated: names are checked the same in every language.
 */

/** The player's language, from the rb_lang cookie (English when unset). */
export async function requestLang(): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(c) ? c : "en";
}

/** ISO region codes for the national teams in the banks; the few without one have their names below. */
const REGION: Record<string, string> = {
  Germany: "DE", France: "FR", Brazil: "BR", Italy: "IT", Spain: "ES", Argentina: "AR", Portugal: "PT", Netherlands: "NL",
  Uruguay: "UY", Switzerland: "CH", Croatia: "HR", Belgium: "BE", Mexico: "MX", Poland: "PL", Japan: "JP", Russia: "RU",
  "United States": "US", Sweden: "SE", Denmark: "DK", Ghana: "GH", "South Korea": "KR", Greece: "GR", Algeria: "DZ",
  Colombia: "CO", Australia: "AU", Tunisia: "TN", Iran: "IR", Turkey: "TR", "Czech Republic": "CZ", Ukraine: "UA", Chile: "CL",
  Egypt: "EG", Austria: "AT", Hungary: "HU", Nigeria: "NG", Serbia: "RS", Morocco: "MA", "South Africa": "ZA", Iceland: "IS",
  "Costa Rica": "CR", Senegal: "SN", Cameroon: "CM", "Bosnia and Herzegovina": "BA", Norway: "NO", Paraguay: "PY",
  Romania: "RO", "Saudi Arabia": "SA", "Ivory Coast": "CI", Peru: "PE", Qatar: "QA", "Republic of Ireland": "IE",
  Slovenia: "SI", Slovakia: "SK", Ecuador: "EC", "New Zealand": "NZ", Panama: "PA", Canada: "CA", Albania: "AL",
  Georgia: "GE", Finland: "FI", Honduras: "HN", Bulgaria: "BG", "DR Congo": "CD", Israel: "IL", Montenegro: "ME",
};
const NO_REGION: Record<string, Partial<Record<Lang, string>>> = {
  England: { es: "Inglaterra", fr: "Angleterre", pt: "Inglaterra", ar: "إنجلترا" },
  Scotland: { es: "Escocia", fr: "Écosse", pt: "Escócia", ar: "اسكتلندا" },
  Wales: { es: "Gales", fr: "pays de Galles", pt: "País de Gales", ar: "ويلز" },
  "Northern Ireland": { es: "Irlanda del Norte", fr: "Irlande du Nord", pt: "Irlanda do Norte", ar: "أيرلندا الشمالية" },
  "Soviet Union": { es: "la Unión Soviética", fr: "URSS", pt: "União Soviética", ar: "الاتحاد السوفيتي" },
  Yugoslavia: { es: "Yugoslavia", fr: "Yougoslavie", pt: "Jugoslávia", ar: "يوغوسلافيا" },
};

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
  ar: { both: "اذكر لاعبًا لعب لكلٍّ من {a} و{b}.", intl: "اذكر لاعبًا دوليًا مع منتخب {n} لعب لنادي {c}.", gk: "اذكر حارس مرمى لعب لنادي {c}." },
};
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w)\}/g, (_, k: string) => v[k] ?? "");

/** The question in the player's language when it follows a known pattern; otherwise unchanged (English). */
export function localizeQuestion(text: string, lang: Lang): string {
  if (lang === "en") return text;
  const p = PATTERNS[lang];
  let m = BOTH.exec(text);
  if (m) return fill(p.both, { a: m[1], b: m[2] });
  m = INTL.exec(text);
  if (m) return fill(p.intl, { n: countryName(m[1], lang), c: m[2] });
  m = GK.exec(text);
  if (m) return fill(p.gk, { c: m[1] });
  return text;
}
