/**
 * Hand-checked corrections to the Wikidata-built banks (daily-reserve.json and unlimited-bank.json), applied every
 * time a question is compiled, so the weekly rebuild can't undo them.
 *
 * - `add`: missing right answers, in the bank's own format ("Canonical|alias|…"). An existing canonical name gets the
 *   aliases instead of a duplicate (see withExtras).
 * - `remove`: canonical answers that are wrong (a Wikidata link that isn't a playing spell, a non-goalkeeper in a
 *   goalkeeper list…), matched without accents or case.
 *
 * Removing never takes points away: an answer already given keeps the key and the points it was marked with.
 * Each entry says why, so the next check can trust it.
 */
export const CORRECTIONS: Record<string, { add?: string[]; remove?: string[] }> = {
  // ---- 9 Nov 2026 check of the daily questions for 9–22 Nov ----
  "ul-both-Q81888-Q18708": { add: ["Kenny Tete|Tete", "Calvin Bassey|Bassey"] },                         // Ajax & Fulham
  "ul-gk-Q104761": { add: ["Matej Kovář|Matej Kovar|Kovar|Kovář"] },                                       // Leverkusen keeper since 2023
  "ul-both-Q8682-Q2052": { remove: ["Mohamed Sissoko"] },                                                  // never played for Real Madrid
  "ul-gk-Q134241": { add: ["Timon Wellenreuther|Wellenreuther"], remove: ["Royston Drenthe"] },           // Drenthe is a winger
  "ul-intl-Q131785-Q18708": { add: ["Joachim Andersen|Andersen"] },                                        // Denmark, Fulham 2020–21 and 2025–
  "ul-both-Q15799-Q38568": { add: ["Lucas Pratto|Pratto", "Giuliano Galoppo|Galoppo"] },                  // River Plate & São Paulo
  "ul-gk-Q8701": { add: ["Jan Oblak|Oblak"] },                                                             // Atlético keeper since 2014
  "ul-both-Q2739-Q17479": { add: ["Gerson|Gérson"] },                                                      // Roma 2016–18, Flamengo
  "ul-both-Q495299-Q32494": { add: ["Kaan Ayhan|Ayhan"] },                                                 // Schalke, Galatasaray 2023–
  "ul-intl-Q163534-Q4512": { add: ["Saša Kalajdžić|Sasa Kalajdzic|Kalajdzic|Kalajdžić"] },                // Austria, Stuttgart 2019–22
  "ul-both-Q483020-Q10329": { add: ["Sergio Ramos|Ramos"] },                                               // Sevilla, PSG 2021–23
  "ul-gk-Q80964": { add: ["Weverton", "Marcelo Lomba|Lomba"] },                                            // Palmeiras keepers
  "ul-intl-Q676899-Q8701": { add: ["Giacomo Raspadori|Raspadori"] },                                       // Italy, Atlético 2025–
  "ul-intl-Q184387-Q18732": { add: ["Mohamed Elyounoussi|Elyounoussi"] },                                  // Norway, Southampton 2018–22
  "ul-intl-Q47050-Q18656": { add: ["Tyrell Malacia|Malacia"] },                                            // Netherlands, Man Utd 2022–
  // ---- 9 Nov 2026, step 2: right answers players typed in Unlimited that the bank didn't have ----
  "ul-both-Q18716-Q19467": { add: ["Andros Townsend|Townsend"] },                                          // Newcastle 2016, Palace 2016–21
  "ul-gk-Q15789": { add: ["Jonas Urbig|Urbig"] },                                                          // Bayern keeper since 2025
  "ul-gk-Q19593": { add: ["Ross Doohan|Doohan"] },                                                         // Celtic keeper
  "ul-gk-Q2609": { add: ["Christos Mandas|Mandas"] },                                                      // Lazio keeper since 2023
  "ul-gk-Q41420": { add: ["Alexander Meyer|Meyer"] },                                                      // Dortmund keeper since 2022
  "ul-gk-Q8723": { add: ["Álvaro Vallés|Alvaro Valles|Valles|Vallés"] },                                    // Betis keeper since 2024
  "ul-gk-Q2052": { add: ["Pietro Terracciano|Terracciano"] },                                              // Fiorentina keeper 2019–25
};
