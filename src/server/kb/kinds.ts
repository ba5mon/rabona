/** What kind of thing a question's answers are, judged from its text. Used to find each answer's Wikipedia article. */
export type AnswerKind = "person" | "club" | "nation" | "women" | "stadium" | "football" | "none";

export function answerKind(text: string): AnswerKind {
  const t = text.toLowerCase();
  if (t.includes("nickname")) return "none";
  // "Name a manager of the England national team" asks for a person, whatever comes later in the sentence.
  if (/^name (a|an|the) (\w+ )?(man|player|manager|goalkeeper|captain|someone|winner|first-choice)\b/.test(t)) return "person";
  if (/stadium|ground/.test(t)) return "stadium";
  if (/club or national team/.test(t)) return "football";
  if (/women's world cup/.test(t) && /country|nation/.test(t)) return "women";
  if (/^name (a|an|one of the ten) .*?(country|nation|national team)/.test(t)) return "nation";
  if (/^name (a|an) .*?club/.test(t)) return "club";
  return "person";
}
