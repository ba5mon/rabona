import "server-only";

const SPECIAL: Record<string, string> = {
  ø: "o", Ø: "o", ß: "ss", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ł: "l", Ł: "l",
  đ: "d", Đ: "d", ı: "i", ð: "d", þ: "th",
};

// Tokens that carry no meaning when comparing names ("FC Barcelona" == "Barcelona").
const DROP_TOKENS = new Set(["fc", "cf", "afc", "the", "football", "club"]);

export function normalize(input: string): string {
  let s = input.trim();
  s = s.replace(/[øØßæÆœŒłŁđĐıðþ]/g, (c) => SPECIAL[c] ?? c);
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.toLowerCase();
  s = s.replace(/&/g, " and ");
  s = s.replace(/['’`´]/g, "");
  s = s.replace(/[^a-z0-9]+/g, " ");
  const tokens = s.split(" ").filter((t) => t && !DROP_TOKENS.has(t));
  return tokens.join(" ");
}

export function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Array(b.length + 1);
  let cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/**
 * Typo tolerance scales with length: one slip from 4 letters ("ajac" → Ajax), two from 9. Three letters and
 * fewer must be exact. A typo is only corrected when the input isn't itself another real name (see matcher).
 */
export function allowedDistance(len: number): number {
  if (len < 4) return 0;
  if (len < 9) return 1;
  return 2;
}
