/** What kind of thing a question's answers are, judged from its text. Used to find each answer's Wikipedia article. */
export type AnswerKind = "person" | "club" | "nation" | "women" | "stadium" | "football" | "none";

/**
 * Works from what the question asks for, however it's worded ("Which club…?", "…: pick a club.",
 * "Who has managed…?"), in this order: nicknames, women's teams, stadiums, club-or-country, clubs, countries,
 * and otherwise people. scripts/check-kb.ts pins every bank question's kind, so a rewording that changes it fails.
 */
export function answerKind(text: string): AnswerKind {
  const t = text.toLowerCase();
  if (t.includes("nickname")) return "none";
  if (/women's world cup/.test(t) && /country|nation/.test(t)) return "women";
  if (/stadium|ground/.test(t)) return "stadium";
  if (/club or national team/.test(t)) return "football";
  // "Which club…", "pick a club", "one of his clubs", "Any club, any era" — unless the question asks who.
  if (/\b(which|pick|give us|any)\b[^?.:]*\bclubs?\b|\bhis clubs\b|'s clubs\b/.test(t) || (/\bclubs?\b/.test(t) && !/\bwho\b/.test(t))) return "club";
  if (/\bwhich (\w+ )?(country|nation)\b|\bgive us a country\b|\bnational teams\b/.test(t)) return "nation";
  return "person";
}
