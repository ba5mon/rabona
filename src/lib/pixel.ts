import { KIT_COLORS, decodeAvatar } from "./shared";

/** 3×5 pixel digits for shirt numbers and scoreboards drawn as pixels. */
export const DIGITS: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "011", "001", "111"],
  "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"], "9": ["111", "101", "111", "001", "111"],
};

const SHIRT = [
  "................",
  "...KKKK..KKKK...",
  "..KKKKKCCKKKKK..",
  ".KKKKKKKKKKKKKK.",
  "KKKKKKKKKKKKKKKK",
  "KKKKKKKKKKKKKKKK",
  "KKK.KKKKKKKK.KKK",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "....KKKKKKKK....",
  "................",
];

export const OUTLINE = "#07051a";

/** The player's kit as a 16×16 grid of colours (null = transparent), outlined like a sprite. */
export function shirtPixels(avatar: string): (string | null)[][] {
  const a = decodeAvatar(avatar);
  const [primary, secondary] = KIT_COLORS[a.color];
  const grid: (string | null)[][] = SHIRT.map((row, y) =>
    [...row].map((c, x) => {
      if (c === ".") return null;
      if (c === "C") return secondary;
      const body = x >= 4 && x <= 11 && y >= 7;
      let alt = false;
      if (a.pattern === "stripes") alt = x % 3 === 1;
      if (a.pattern === "hoops") alt = y % 4 === 1;
      if (a.pattern === "sash") alt = Math.abs(x - y + 1) <= 1;
      if (a.pattern === "halves") alt = x >= 8;
      if (a.pattern === "checks") alt = (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 1;
      if (a.pattern === "pinstripe") alt = x % 2 === 1 && y >= 3;
      if (a.pattern === "chevron") alt = y === 7 + Math.abs(x - 7.5) - 0.5 || y === 8 + Math.abs(x - 7.5) - 0.5;
      if (a.pattern === "quarters") alt = (x >= 8) !== (y >= 10);
      if (a.pattern === "camo") alt = ((x * 7 + y * 13) % 11 < 4) || ((x * 5 + y * 3) % 9 === 0);
      const everywhere = a.pattern === "halves" || a.pattern === "hoops" || a.pattern === "checks" || a.pattern === "quarters" || a.pattern === "camo";
      return alt && (body || everywhere) ? secondary : primary;
    }),
  );
  // Squad number on the chest.
  const num = String(a.number);
  const ink = a.pattern === "plain" ? secondary : "#fff6e3";
  const width = num.length * 4 - 1;
  const x0 = 8 - Math.ceil(width / 2);
  [...num].forEach((d, i) =>
    DIGITS[d].forEach((row, dy) =>
      [...row].forEach((bit, dx) => {
        if (bit === "1") grid[8 + dy][x0 + i * 4 + dx] = ink;
      }),
    ),
  );
  // 1px dark outline around the shape.
  const out = grid.map((r) => [...r]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (grid[y][x]) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx]);
      if (near) out[y][x] = OUTLINE;
    }
  return out;
}
