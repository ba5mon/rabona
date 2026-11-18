import "server-only";
import { otherNames } from "./names-i18n";

/**
 * Answers typed in Arabic script. The accepted answers are Latin-script names, and Arabic usually doesn't write
 * short vowels, so both sides are reduced to the consonants you'd hear, grouped where the two scripts disagree:
 * "ميسي" and "Messi" are both m·s, "رونالدو" and "Ronaldo" r·n·l·d, "إبراهيموفيتش" and "Ibrahimovic" b·r·m·f·x.
 * Letters a name may be written several ways with (w as و or ف, Slavic -ić as تش, x as كس or تش, ch as تش or ك)
 * give the Latin name several skeletons; any of them may match.
 */

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
export const hasArabic = (s: string) => ARABIC.test(s);

// Arabic letters → consonant classes ('' = a vowel, a carrier or a silent letter).
const AR: Record<string, string> = {
  "ا": "", "أ": "", "إ": "", "آ": "", "ء": "", "ؤ": "", "ئ": "", "ى": "", "ة": "", "ع": "", "ه": "", "ح": "", "و": "", "ي": "",
  "ب": "b", "پ": "b", "ت": "t", "ط": "t", "ث": "t", "ج": "g", "غ": "g", "گ": "g", "ڨ": "g", "خ": "k", "د": "d", "ذ": "d",
  "ض": "d", "ظ": "d", "ر": "r", "ز": "s", "ژ": "g", "س": "s", "ص": "s", "ش": "x", "ف": "f", "ڤ": "f", "ق": "k", "ك": "k",
  "ک": "k", "ل": "l", "م": "m", "ن": "n",
};

const collapse = (s: string) => s.replace(/(.)\1+/g, "$1");

/** The consonant skeleton of Arabic-script input ("ميسي" → "ms"), words joined. `keepArticle` keeps a leading al-. */
export function arabicSkeleton(input: string, keepArticle = false): string {
  let s = input.normalize("NFC").replace(/[ً-ٰٟـ]/g, ""); // short-vowel marks and tatweel
  if (!keepArticle) s = s.replace(/(^|\s)ال(?=\S{3,})/g, "$1");               // the article al- ("الأهلي" → "أهلي")
  s = s.replace(/تش/g, "ش");                                                 // ch / -ić written as t+sh
  let out = "";
  for (const ch of s) out += AR[ch] ?? "";
  return collapse(out);
}

/** A looser skeleton for "Did you mean …?": f dropped (w is و or ف), d/t, s/x, g/k and ts/s merged. */
export const looseSkeleton = (sk: string) => collapse(sk.replace(/ts/g, "s").replace(/f/g, "").replace(/d/g, "t").replace(/x/g, "s").replace(/g/g, "k"));

/** The consonant skeletons a normalized Latin name ("lewandowski") may be written with in Arabic. */
export function latinSkeletons(key: string): string[] {
  const bare = key.replace(/^(ac|as|ss|sl|sv|vfb|vfl|rc|rcd|cd|sd|ud|cf|fk|sk|nk|gnk) /, "");   // AC Milan → ميلان
  // Words stay apart until the end, so word-final rules see each word's end.
  let variants = [...new Set([key, bare])].map((k) => k.replace(/tsch|tch/g, "X"));       // Tchouaméni: تشواميني
  const fork = (re: RegExp, ...ways: string[]) => {
    if (!variants.some((v) => re.test(v))) return;
    variants = variants.flatMap((v) => ways.map((w) => v.replace(re, w)));
  };
  fork(/ic(?= |$)|ic(?=[^aeiouy ])/g, "iX", "ik");          // Modrić: مودريتش
  fork(/ch/g, "X", "k");                                     // Chiellini (ك), Chicharito (تش)
  fork(/(^| )x|(?<=[^aeiouy ])x/g, "$1X", "$1ks");           // Xavi: تشافي (X = the sh sound); Alex: أليكس
  fork(/w/g, "", "f");                                       // Rooney's w (و) / Lewandowski's w (ف)
  fork(/cc(?=[ei])/g, "X", "cc");                            // Italian cc said ch: Bonucci بونوتشي, Pucci
  fork(/c(?=[ei])/g, "s", "X");                              // Barcelona (س or ش)
  fork(/j/g, "g", "", "kh");                                 // Jordi (ج) / Juventus, Van Dijk (ي) / Jesús (خ)
  fork(/(?<=[aeiou])ll(?=[aeiou])/g, "l", "");               // Casillas, Villarreal: كاسياس, فياريال (ll said y)
  fork(/(?<=[aeiou])(s|x|t|d|z)(?= |$)/g, "$1", "");         // Courtois, Trezeguet: the French silent last letter
  fork(/(?<= |^)st/g, "st", "Xt");                           // Schweinsteiger's st said sht: شتايغر
  return [...new Set(variants.map((v) => {
    let s = v.replace(/ /g, "");
    s = s.replace(/x/g, "ks").replace(/X/g, "x").replace(/sch|sh|cz|sz/g, "x").replace(/zh|dj|dzh/g, "g").replace(/ph/g, "f").replace(/th/g, "t");
    s = s.replace(/kh|gh/g, (m) => m[0]).replace(/ck|qu|q/g, "k").replace(/x(?=s)/g, "k");
    s = s.replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/z/g, "s").replace(/j/g, "g").replace(/p/g, "b").replace(/v/g, "f");
    s = s.replace(/[aeiouyhw]/g, "");
    return collapse(s);
  }))];
}

/** Countries are called by other names in Arabic (Germany ألمانيا, England إنجلترا, Morocco المغرب): see names-i18n.ts. */
export function arabicCountryName(englishName: string): string | null {
  return otherNames(englishName).arabic[0] ?? null;
}
