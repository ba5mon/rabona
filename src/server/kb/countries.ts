import type { Lang } from "@/lib/i18n";

/** ISO region codes for the national teams in the banks; the few without one have their names below. */
export const REGION: Record<string, string> = {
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
export const NO_REGION: Record<string, Partial<Record<Lang, string>>> = {
  England: { es: "Inglaterra", fr: "Angleterre", pt: "Inglaterra", ar: "إنجلترا" },
  Scotland: { es: "Escocia", fr: "Écosse", pt: "Escócia", ar: "اسكتلندا" },
  Wales: { es: "Gales", fr: "pays de Galles", pt: "País de Gales", ar: "ويلز" },
  "Northern Ireland": { es: "Irlanda del Norte", fr: "Irlande du Nord", pt: "Irlanda do Norte", ar: "أيرلندا الشمالية" },
  "Soviet Union": { es: "la Unión Soviética", fr: "URSS", pt: "União Soviética", ar: "الاتحاد السوفيتي" },
  Yugoslavia: { es: "Yugoslavia", fr: "Yougoslavie", pt: "Jugoslávia", ar: "يوغوسلافيا" },
};

