import type { Dict, Lang } from "@/lib/i18n";
import ar from "./ar.json";
import es from "./es.json";
import fr from "./fr.json";
import pt from "./pt.json";

/** Translations by English text. English itself needs none. */
export const DICTS: Record<Exclude<Lang, "en">, Dict> = { es, fr, ar, pt };
export const dictFor = (lang: Lang): Dict | null => (lang === "en" ? null : DICTS[lang]);
