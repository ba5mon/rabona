import "server-only";
import { normalize } from "./normalize";
import { NO_REGION, REGION } from "./countries";

/**
 * Names in the players' languages. Answers are stored in English, but players type the names they use at home:
 * "Alemania", "Allemagne", "Alemanha", "ألمانيا" for Germany, "Bayern Múnich", "إشبيلية" for Sevilla. For every
 * answer this gives the other names it is known by:
 * - countries: their names in Spanish, French, Portuguese and Arabic (from the runtime's own country names, so every
 *   country works, not just a list), plus the short and everyday forms people type (EEUU, Holanda, Corée, أمريكا);
 * - clubs and players with a different name in a language (EXONYMS): Spanish/French/Portuguese spellings, and
 *   Arabic names that are not a sound-for-sound spelling (البارسا, الترجي, إشبيلية) or that the consonant matching
 *   in arabic.ts would confuse (الهلال vs الأهلي, السويد vs السعودية).
 * Latin names become aliases of the answer (matcher.ts compile); Arabic ones are matched whole before the consonant
 * skeleton (matcher.ts arabicHits). All are the same names, so nothing here can make a wrong answer right.
 */

const LANGS = ["es", "fr", "pt", "ar"] as const;

/** English name → ISO region, for every country the runtime knows, plus the football names the banks use. */
let BY_NAME: Map<string, string> | null = null;
const FOOTBALL_NAMES: Record<string, string> = {
  "ivory coast": "CI", "czech republic": "CZ", "republic of ireland": "IE", "dr congo": "CD", congo: "CG", turkey: "TR",
  "united states": "US", "south korea": "KR", "north korea": "KP", "bosnia and herzegovina": "BA", "cape verde": "CV",
  "dutch east indies": "ID", "china pr": "CN", "korea republic": "KR", "ir iran": "IR",
  "chinese taipei": "TW", "macedonia": "MK", "north macedonia": "MK", "eswatini": "SZ", "palestine": "PS",
};
function codeOf(englishName: string): string | null {
  if (!BY_NAME) {
    BY_NAME = new Map();
    try {
      const en = new Intl.DisplayNames(["en"], { type: "region" });
      for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b), name = en.of(code);
        if (name && name !== code) BY_NAME.set(normalize(name), code);
      }
    } catch { /* no Intl data: the lists below still work */ }
    for (const [name, code] of Object.entries(REGION)) BY_NAME.set(normalize(name), code);
    for (const [name, code] of Object.entries(FOOTBALL_NAMES)) BY_NAME.set(normalize(name), code);
  }
  return BY_NAME.get(normalize(englishName)) ?? null;
}

const DN = new Map<string, Intl.DisplayNames | null>();
function regionName(code: string, lang: string): string | null {
  if (!DN.has(lang)) { try { DN.set(lang, new Intl.DisplayNames([lang], { type: "region" })); } catch { DN.set(lang, null); } }
  const n = DN.get(lang)?.of(code);
  return n && n !== code ? n : null;
}

/** Everyday forms of country names that the runtime's names don't cover, by English name. */
const COUNTRY_EXTRAS: Record<string, string[]> = {
  "United States": ["EEUU", "EE UU", "EE. UU.", "EUA", "Estados Unidos de America", "Etats-Unis", "Etats Unis", "أمريكا", "امريكا", "الولايات المتحدة", "الولايات المتحدة الأمريكية"],
  Netherlands: ["Holanda", "Hollande", "Pays Bas", "Paises Bajos", "Paises Baixos", "هولندا"],
  "South Korea": ["Corea", "Coreia", "Coree", "Corée", "Corea del Sur", "Coreia do Sul", "كوريا", "كوريا الجنوبية"],
  "North Korea": ["Corea del Norte", "Coreia do Norte", "Corée du Nord", "كوريا الشمالية"],
  "Czech Republic": ["Republica Checa", "República Checa", "Chequia", "Republique tcheque", "République tchèque", "Tchéquie", "Republica Tcheca", "República Tcheca", "Tchequia", "Chequia", "التشيك", "جمهورية التشيك", "تشيكيا"],
  "Ivory Coast": ["Costa de Marfil", "Cote d'Ivoire", "Côte d'Ivoire", "Costa do Marfim", "ساحل العاج", "كوت ديفوار"],
  "United Arab Emirates": ["Emiratos", "Emiratos Arabes", "EAU", "Emirats", "Emirats arabes unis", "Emirados", "الإمارات", "الامارات"],
  "Saudi Arabia": ["Arabia Saudi", "Arabia Saudita", "Arabie saoudite", "Arabia Saudita", "Arábia Saudita", "السعودية"],
  Turkey: ["Turquia", "Turquía", "Turquie", "تركيا"],
  "Soviet Union": ["URSS", "Union Sovietica", "Unión Soviética", "Union sovietique", "Union soviétique", "Uniao Sovietica", "União Soviética", "الاتحاد السوفيتي", "الاتحاد السوفياتي"],
  Yugoslavia: ["Yugoslavia", "Yougoslavie", "Jugoslavia", "Jugoslávia", "يوغوسلافيا"],
  "Republic of Ireland": ["Irlanda", "Irlande", "Eire", "أيرلندا", "ايرلندا", "جمهورية أيرلندا"],
  "Northern Ireland": ["Irlanda del Norte", "Irlande du Nord", "Irlanda do Norte", "أيرلندا الشمالية", "ايرلندا الشمالية"],
  England: ["Inglaterra", "Angleterre", "إنجلترا", "انجلترا", "انكلترا", "إنكلترا"],
  Scotland: ["Escocia", "Ecosse", "Écosse", "Escócia", "اسكتلندا", "إسكتلندا"],
  Wales: ["Gales", "Pays de Galles", "Pais de Gales", "País de Gales", "ويلز"],
  "DR Congo": ["RD Congo", "RDC", "Republica Democratica del Congo", "Congo Kinshasa", "الكونغو الديمقراطية"],
  Iran: ["Irán", "Irão", "Irã", "إيران", "ايران"],
  Iraq: ["Irak", "Iraque", "العراق"],
  Morocco: ["Marruecos", "Maroc", "Marrocos", "المغرب"],
  Germany: ["Alemania", "Allemagne", "Alemanha", "ألمانيا", "المانيا"],
  "West Germany": ["Alemania Federal", "Alemania Occidental", "RFA", "Allemagne de l'Ouest", "Alemanha Ocidental", "ألمانيا الغربية"],
  "East Germany": ["Alemania Oriental", "RDA", "Allemagne de l'Est", "Alemanha Oriental", "ألمانيا الشرقية"],
  Czechoslovakia: ["Checoslovaquia", "Tchecoslovaquie", "Tchécoslovaquie", "Checoslovaquia", "Tchecoslovaquia", "Tchecoslováquia", "تشيكوسلوفاكيا"],
  "Dutch East Indies": ["Indias Orientales Neerlandesas", "Indes orientales neerlandaises", "Índias Orientais Holandesas", "جزر الهند الشرقية الهولندية"],
  Qatar: ["Catar", "قطر"],
  China: ["الصين"],
  Kuwait: ["الكويت"],
  "Bosnia and Herzegovina": ["Bosnia", "Bosnie", "Bósnia", "البوسنة", "البوسنة والهرسك"],
  "Trinidad and Tobago": ["Trinidad y Tobago", "Trinite et Tobago", "Trinidad e Tobago", "ترينيداد وتوباغو"],
  "New Zealand": ["Nueva Zelanda", "Nouvelle-Zelande", "Nova Zelandia", "نيوزيلندا"],
  "South Africa": ["Sudafrica", "Sudáfrica", "Afrique du Sud", "Africa do Sul", "África do Sul", "جنوب أفريقيا", "جنوب افريقيا"],
  "United Kingdom": ["Reino Unido", "Royaume-Uni", "المملكة المتحدة"],
};

/** Clubs and players called differently in a language, by the canonical (English) name used in the banks. */
const EXONYMS: Record<string, string[]> = {
  // clubs: Spanish, French, Portuguese
  "Bayern Munich": ["Bayern Munich", "Bayern Múnich", "Bayern de Munich", "Bayern de Munique", "Bayern Munique", "Bayern", "بايرن ميونخ", "بايرن ميونيخ", "البايرن", "بايرن"],
  "Inter Milan": ["Inter", "Internazionale", "Inter de Milán", "Inter de Milan", "Inter de Milão", "Inter Milão", "إنتر", "انتر", "الإنتر", "الانتر", "إنتر ميلان", "انتر ميلان"],
  "AC Milan": ["Milan", "Milán", "Milão", "ميلان", "إيه سي ميلان", "اي سي ميلان"],
  "FC Barcelona": ["Barcelona", "Barça", "Barca", "Barcelone", "Barcelonne", "برشلونة", "البارسا", "بارسا", "البرسا"],
  "Real Madrid": ["Real Madri", "ريال مدريد", "الريال", "ريال"],
  "Atlético Madrid": ["Atlético de Madrid", "Atletico de Madrid", "Atlético de Madri", "Atletico de Madri", "Atleti", "أتلتيكو مدريد", "اتلتيكو مدريد", "أتلتيكو", "اتلتيكو"],
  "Paris Saint-Germain": ["PSG", "París Saint-Germain", "Paris SG", "باريس سان جيرمان", "باريس سان جرمان", "باريس", "البي إس جي"],
  "Olympique de Marseille": ["Marseille", "Marsella", "Marselha", "مارسيليا", "أولمبيك مارسيليا"],
  "Olympique Lyonnais": ["Lyon", "Lyón", "Lião", "ليون", "أولمبيك ليون"],
  Napoli: ["Nápoles", "Naples", "Napoles", "نابولي"],
  Sevilla: ["Sevilla", "Séville", "Seville", "Sevilha", "إشبيلية", "اشبيلية", "سيفيا"],
  Villarreal: ["فياريال", "فيلاريال"],
  "Sporting CP": ["Sporting Lisbon", "Sporting de Lisboa", "Sporting Lisboa", "Sporting Lisbonne", "Sporting Portugal", "سبورتينغ لشبونة", "سبورتنغ لشبونة", "سبورتينغ"],
  Benfica: ["Benfica Lisbonne", "Benfica Lisboa", "بنفيكا"],
  Porto: ["FC Porto", "بورتو"],
  Juventus: ["Juve", "Juventus de Turin", "Juventus Turin", "يوفنتوس", "اليوفي", "يوفي"],
  "AS Roma": ["Roma", "Rome", "روما"],
  Lazio: ["Lazio Rome", "لاتسيو", "لاتسيو روما"],
  "Tottenham Hotspur": ["Tottenham", "Spurs", "توتنهام"],
  "Manchester United": ["Man United", "Man Utd", "مانشستر يونايتد", "اليونايتد"],
  "Manchester City": ["Man City", "مانشستر سيتي", "السيتي"],
  Liverpool: ["ليفربول"],
  Arsenal: ["أرسنال", "آرسنال", "ارسنال"],
  Chelsea: ["تشيلسي"],
  "Borussia Dortmund": ["Dortmund", "BVB", "دورتموند", "بوروسيا دورتموند"],
  "Bayer Leverkusen": ["Leverkusen", "ليفركوزن", "باير ليفركوزن"],
  Ajax: ["Ajax Amsterdam", "Ajax de Amsterdam", "أياكس", "اياكس", "أياكس أمستردام"],
  Galatasaray: ["غلطة سراي", "جالطة سراي", "غلطه سراي"],
  "Fenerbahçe": ["فنربخشة", "فنرباتشي", "فناربخشة"],
  "Beşiktaş": ["بشكتاش", "بيشكتاش"],
  Celtic: ["سيلتيك"],
  Rangers: ["رينجرز"],
  "Al-Hilal": ["Al Hilal", "الهلال"],
  "Al-Nassr": ["Al Nassr", "النصر"],
  "Al-Ittihad": ["Al Ittihad", "الاتحاد", "اتحاد جدة"],
  "Al-Ahli": ["Al Ahli Saudi", "الأهلي السعودي", "أهلي جدة"],
  "Al Ahly": ["Al-Ahly", "الأهلي", "الأهلي المصري", "الاهلي"],
  Zamalek: ["الزمالك"],
  "Wydad Casablanca": ["Wydad", "الوداد", "الوداد البيضاوي", "وداد"],
  "Raja Casablanca": ["Raja", "الرجاء", "الرجاء البيضاوي", "رجاء"],
  "Espérance de Tunis": ["Esperance", "Taraji", "الترجي", "الترجي التونسي", "الترجي الرياضي"],
  "Club Africain": ["الإفريقي", "النادي الإفريقي"],
  "Étoile du Sahel": ["Etoile du Sahel", "النجم الساحلي"],
  "CR Belouizdad": ["شباب بلوزداد"],
  "MC Alger": ["مولودية الجزائر"],
  "JS Kabylie": ["شبيبة القبائل"],
  // Arab and North African players, by the Arabic names everyone uses (their consonants can match other answers)
  "Mohamed Salah": ["محمد صلاح", "صلاح", "مو صلاح"],
  "Riyad Mahrez": ["رياض محرز", "محرز"],
  "Achraf Hakimi": ["أشرف حكيمي", "اشرف حكيمي", "حكيمي"],
  "Hakim Ziyech": ["حكيم زياش", "زياش"],
  "Karim Benzema": ["كريم بنزيما", "بنزيما"],
  "Zinedine Zidane": ["زين الدين زيدان", "زيدان"],
  "Mohamed Aboutrika": ["محمد أبو تريكة", "أبو تريكة", "ابو تريكة", "أبوتريكة", "ابوتريكة"],
  "Youssef En-Nesyri": ["يوسف النصيري", "النصيري"],
  "Sofyan Amrabat": ["سفيان أمرابط", "أمرابط", "امرابط"],
  "Yassine Bounou": ["ياسين بونو", "بونو"],
  "Noussair Mazraoui": ["نصير مزراوي", "مزراوي"],
  "Brahim Díaz": ["إبراهيم دياز", "ابراهيم دياز", "براهيم دياز"],
  "Omar Marmoush": ["عمر مرموش", "مرموش"],
  "Islam Slimani": ["إسلام سليماني", "سليماني"],
  "Wahbi Khazri": ["وهبي الخزري", "الخزري"],
  "Ali Maâloul": ["علي معلول", "معلول"],
  "Mehdi Benatia": ["مهدي بنعطية", "بنعطية", "بن عطية"],
  "Nordin Amrabat": ["نور الدين أمرابط"],
  "Majed Abdullah": ["ماجد عبد الله"],
  "Mohamed Al-Deayea": ["محمد الدعيع", "الدعيع"],
  "Younis Mahmoud": ["يونس محمود"],
  "Omar Abdulrahman": ["عمر عبد الرحمن", "عموري"],
  "Akram Afif": ["أكرم عفيف", "اكرم عفيف", "عفيف"],
  "Almoez Ali": ["المعز علي"],
  // players whose Arabic name isn't a sound-for-sound spelling of the Latin one
  "Xavi": ["تشافي", "شافي", "تشابي", "تشافي هيرنانديز"],
  "Xavi Hernández": ["تشافي", "شافي", "تشابي", "تشافي هيرنانديز", "تشافي هرنانديز"],
  "Mesut Özil": ["مسعود أوزيل", "مسعود اوزيل", "أوزيل", "اوزيل"],
  "Hakan Çalhanoğlu": ["تشالهانوغلو", "شالهانوغلو", "هاكان تشالهانوغلو", "كالهانوغلو"],
  "Federico Valverde": ["فالفيردي", "فيدي فالفيردي", "فيديريكو فالفيردي"],
  "Mohamed Elneny": ["النني", "محمد النني"],
  "Mahmoud Trezeguet": ["تريزيغيه", "تريزيجيه", "محمود تريزيغيه", "محمود تريزيجيه"],
  "Ahmed Hegazi": ["حجازي", "أحمد حجازي"],
  "Hatem Ben Arfa": ["بن عرفة", "حاتم بن عرفة"],
  "Ismaël Bennacer": ["بن ناصر", "إسماعيل بن ناصر"],
  "Salem Al-Dawsari": ["الدوسري", "سالم الدوسري"],
  "Yasser Al-Qahtani": ["القحطاني", "ياسر القحطاني"],
  "Sami Al-Jaber": ["سامي الجابر", "الجابر"],
  "Thibaut Courtois": ["كورتوا", "تيبو كورتوا"],
  "Aurélien Tchouaméni": ["تشواميني", "أوريليان تشواميني"],
  "Bastian Schweinsteiger": ["شفاينشتايغر", "شفاينشتايجر", "شفاينستايغر"],
  "Iker Casillas": ["كاسياس", "كاسيياس", "إيكر كاسياس", "ايكر كاسياس"],
  "David Villa": ["فيا", "دافيد فيا", "ديفيد فيا"],
  "Raúl": ["راؤول", "راوول", "رائول"],
  "Pelé": ["بيليه", "بيلي"],
  "Diego Maradona": ["مارادونا", "دييغو مارادونا"],
  "Dro Fernández": ["درو", "درو فرنانديز", "درو فيرنانديز"], // "درو" alone is too short for the sound match
  "Toby Alderweireld": ["ألدرفيرلد", "الدرفيرلد", "الديرفايلرد", "ألديرفايرلد", "توبي ألدرفيرلد"],
  "Yann Aurel Bisseck": ["بيسيك", "بيشيك", "يان بيسيك", "يان أوريل بيسيك"],
};

export interface OtherNames { latin: string[]; arabic: string[] }
const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const CACHE = new Map<string, OtherNames>();
const EXO = new Map(Object.entries(EXONYMS).map(([k, v]) => [normalize(k), v]));
const EXTRA = new Map(Object.entries(COUNTRY_EXTRAS).map(([k, v]) => [normalize(k), v]));
const NO_REG = new Map(Object.entries(NO_REGION).map(([k, v]) => [normalize(k), v]));

/** The other names an answer (its English display name) is known by, split by script. */
export function otherNames(display: string): OtherNames {
  const k = normalize(display);
  const hit = CACHE.get(k);
  if (hit) return hit;
  const names: string[] = [];
  const code = codeOf(display);
  if (code) for (const l of LANGS) { const n = regionName(code, l); if (n) names.push(n); }
  const own = NO_REG.get(k);
  if (own) for (const l of LANGS) if (own[l]) names.push(own[l]!);
  names.push(...(EXTRA.get(k) ?? []), ...(EXO.get(k) ?? []));
  const out: OtherNames = {
    latin: [...new Set(names.filter((n) => !ARABIC.test(n)).flatMap(withoutArticle))].filter((n) => normalize(n) && normalize(n) !== k),
    arabic: [...new Set(names.filter((n) => ARABIC.test(n)))],
  };
  CACHE.set(k, out);
  return out;
}

/** "la Unión Soviética", "les Pays-Bas", "o Brasil" are typed with and without the article. */
function withoutArticle(n: string): string[] {
  const bare = n.replace(/^(la|le|les|el|los|las|l'|o|os|a|as)\s+/i, "").replace(/^l'/i, "");
  return bare !== n ? [n, bare] : [n];
}

/** Arabic text compared letter for letter: no vowel marks or tatweel, the alif and final forms unified, spaces single. */
export function arabicKey(s: string): string {
  return s.normalize("NFC")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿\s]/g, "")
    .replace(/\s+/g, " ").trim();
}
/** The same without the article al- on each word ("الأهلي" → "اهلي"), so both ways of typing match. */
export function arabicKeyBare(s: string): string {
  return arabicKey(s).split(" ").map((w) => (w.length > 4 && w.startsWith("ال") ? w.slice(2) : w)).join(" ");
}
