/**
 * Football-flavoured random player names for the first-visit prompt, e.g. "Rabona Wizard 27".
 * Every combination fits the username rules: 2–20 letters, numbers and spaces.
 */
const FIRST = [
  "Rabona", "Panenka", "Nutmeg", "Volley", "Top Bins", "Bicycle", "Golden", "Libero", "Tiki Taka", "Chip Shot",
  "Back Heel", "Cruyff", "Stepover", "Scorpion", "Overhead", "False Nine", "Sweeper", "Curler", "Rocket", "Bending",
];
const SECOND = ["King", "Kid", "Wizard", "Maestro", "Ace", "Boss", "Legend", "Fox", "Hero", "Magician", "Captain", "Genius", "Machine"];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export function randomName(): string {
  for (let i = 0; i < 20; i++) {
    const name = `${pick(FIRST)} ${pick(SECOND)} ${10 + Math.floor(Math.random() * 90)}`;
    if (name.length <= 20) return name;
  }
  return `${pick(FIRST)} ${10 + Math.floor(Math.random() * 90)}`;
}
