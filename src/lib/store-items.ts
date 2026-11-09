import { FREE_COLORS, FREE_PATTERNS, KIT_COLORS, PATTERNS, type Pattern } from "./shared";

/**
 * The store: cosmetic items bought with coins (earned only). Patterns and colourways unlock more kit options on the
 * profile; the other slots dress the avatar and the name wherever players are listed.
 */
export type Slot = "pattern" | "color" | "bg" | "frame" | "name" | "flair";
export const SLOTS: { id: Slot; label: string; blurb: string }[] = [
  { id: "pattern", label: "Patterns", blurb: "New kit designs for your shirt" },
  { id: "color", label: "Colourways", blurb: "Special kit colours" },
  { id: "bg", label: "Backgrounds", blurb: "Behind your avatar" },
  { id: "frame", label: "Frames", blurb: "Around your avatar" },
  { id: "name", label: "Name colours", blurb: "Your name on every table" },
  { id: "flair", label: "Flair", blurb: "A badge next to your name" },
];

export interface StoreItem {
  id: string; // "<slot>:<value>"
  slot: Slot;
  name: string;
  price: number;
  /** pattern: Pattern · color: index into KIT_COLORS · bg/frame/name: a colour or gradient · flair: a pixel icon (src/components/PixelIcon.tsx) */
  value: string;
}

const PATTERN_PRICES: Partial<Record<Pattern, [string, number]>> = {
  checks: ["Checks", 300], pinstripe: ["Pinstripe", 250], chevron: ["Chevron", 400], quarters: ["Quarters", 350], camo: ["Camo", 600],
};
const COLOR_NAMES: [string, number][] = [["Black & gold", 500], ["Neon", 400], ["Platinum", 600], ["Galaxy", 800], ["Fire", 450], ["Vintage", 300]];

export const BACKGROUNDS: Record<string, string> = {
  pitch: "repeating-linear-gradient(0deg,#1f7a1f 0 6px,#238a23 6px 12px)",
  night: "radial-gradient(circle at 50% 120%,#3b2f8f,#0b0822 70%)",
  sunset: "linear-gradient(180deg,#ff7a59,#ffb347 55%,#3b1d5e)",
  galaxy: "radial-gradient(circle at 30% 30%,#c77dff 0 6%,transparent 7%),radial-gradient(circle at 70% 60%,#3ee6ff 0 4%,transparent 5%),linear-gradient(135deg,#1a0b3d,#3b0b5e)",
  gold: "linear-gradient(135deg,#8a5a00,#ffd23f 45%,#fff3b0 50%,#ffd23f 55%,#8a5a00)",
};
export const FRAMES: Record<string, string> = { bronze: "#cd7f32", silver: "#d9e2f2", gold: "#ffd23f", diamond: "#7df9ff" };
export const NAME_COLORS: Record<string, string> = {
  gold: "#ffd23f", cyan: "#3ee6ff", pink: "#ff5c93", lime: "#9dff6a",
  rainbow: "linear-gradient(90deg,#ff5c5c,#ffd23f,#7cf03d,#3ee6ff,#c77dff)",
};

export const STORE_ITEMS: StoreItem[] = [
  ...PATTERNS.slice(FREE_PATTERNS).map((p) => ({ id: `pattern:${p}`, slot: "pattern" as const, name: PATTERN_PRICES[p]![0], price: PATTERN_PRICES[p]![1], value: p })),
  ...KIT_COLORS.slice(FREE_COLORS).map((_, i) => ({ id: `color:${FREE_COLORS + i}`, slot: "color" as const, name: COLOR_NAMES[i][0], price: COLOR_NAMES[i][1], value: String(FREE_COLORS + i) })),
  { id: "bg:pitch", slot: "bg", name: "Pitch", price: 150, value: "pitch" },
  { id: "bg:night", slot: "bg", name: "Floodlights", price: 300, value: "night" },
  { id: "bg:sunset", slot: "bg", name: "Sunset", price: 300, value: "sunset" },
  { id: "bg:galaxy", slot: "bg", name: "Galaxy", price: 800, value: "galaxy" },
  { id: "bg:gold", slot: "bg", name: "Golden", price: 1500, value: "gold" },
  { id: "frame:bronze", slot: "frame", name: "Bronze", price: 200, value: "bronze" },
  { id: "frame:silver", slot: "frame", name: "Silver", price: 500, value: "silver" },
  { id: "frame:gold", slot: "frame", name: "Gold", price: 1200, value: "gold" },
  { id: "frame:diamond", slot: "frame", name: "Diamond", price: 3000, value: "diamond" },
  { id: "name:cyan", slot: "name", name: "Cyan", price: 250, value: "cyan" },
  { id: "name:pink", slot: "name", name: "Pink", price: 250, value: "pink" },
  { id: "name:lime", slot: "name", name: "Lime", price: 250, value: "lime" },
  { id: "name:gold", slot: "name", name: "Gold", price: 400, value: "gold" },
  { id: "name:rainbow", slot: "name", name: "Rainbow", price: 2000, value: "rainbow" },
  { id: "flair:bolt", slot: "flair", name: "Lightning", price: 100, value: "bolt" },
  { id: "flair:fire", slot: "flair", name: "On fire", price: 150, value: "flame" },
  { id: "flair:target", slot: "flair", name: "Sniper", price: 150, value: "target" },
  { id: "flair:brain", slot: "flair", name: "Big brain", price: 200, value: "bulb" },
  { id: "flair:magic", slot: "flair", name: "Magician", price: 400, value: "wand" },
  { id: "flair:goat", slot: "flair", name: "G.O.A.T.", price: 1000, value: "goat" },
  { id: "flair:crown", slot: "flair", name: "Crown", price: 2500, value: "crown" },
];
export const ITEM_BY_ID = new Map(STORE_ITEMS.map((i) => [i.id, i]));

/** Each flair's colour (flairs are pixel icons, drawn in this colour). */
export const FLAIR_COLORS: Record<string, string> = { bolt: "#ffd23f", flame: "#ff9f1c", target: "#ff4d6d", bulb: "#fff0a0", wand: "#c77dff", goat: "#fff6e3", crown: "#ffd23f" };

/** What a player wears around their kit, as shown on the tables (ids of equipped items per slot). */
export interface Look { bg?: string; frame?: string; name?: string; flair?: string }

/** The look from equipped items (unknown or unequipped slots are left out). */
export function lookFrom(equipped: Record<string, string> | undefined): Look {
  const out: Look = {};
  for (const slot of ["bg", "frame", "name", "flair"] as const) {
    const item = equipped?.[slot] ? ITEM_BY_ID.get(equipped[slot]) : undefined;
    if (item && item.slot === slot) out[slot] = item.value;
  }
  return out;
}
