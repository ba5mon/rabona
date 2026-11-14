import "server-only";
import { FORMATIONS, MAX_PER_CLUB, slotsOf, type Footballer, type Formation, type Tactic } from "@/lib/manager";
import { PATTERNS, encodeAvatar, FREE_COLORS, FREE_PATTERNS } from "@/lib/shared";
import { rng } from "../daily";
import { byPos } from "./pool";
import type { Side } from "./sim";

/**
 * Computer teams fill every league to 20 until players take their places. Everything about one comes from its seed:
 * a made-up name, a kit, a formation and an XI of real footballers around a target rating that depends on the tier
 * (tier 1 bots are tough, the bottom tiers' are beatable with a sensible XI).
 */
const FIRST = ["Pixel", "Byte", "Retro", "Turbo", "Arcade", "Neon", "Cosmo", "Dynamo", "Royal", "Atletico", "Real", "Sporting", "Racing",
  "Inter", "Olympic", "Union", "Rapid", "Vapor", "Rocket", "Thunder", "Lunar", "Solar", "Velvet", "Iron", "Golden", "Crimson", "Azure",
  "Emerald", "Silver", "Northern", "Southern", "Eastern", "Western", "Harbour", "Valley", "Forest", "Castle", "Bridge", "Coastal", "Highland"];
const LAST = ["Rovers", "United", "Wanderers", "Athletic", "City", "Rangers", "Albion", "Town", "FC", "Strikers", "Comets", "Dragons",
  "Falcons", "Lions", "Wolves", "Sharks", "Stars", "Knights", "Pirates", "Titans", "Phoenix", "Hornets", "Ravens", "Foxes"];
const FORMS = Object.keys(FORMATIONS) as Formation[];
const BOT_TACTICS: Tactic[] = ["balanced", "balanced", "balanced", "attack", "defend", "counter", "possession"];

export function botIdentity(seed: string): { name: string; seed: string; avatar: string } {
  const r = rng(`bot-name:${seed}`);
  const name = `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
  const avatar = encodeAvatar({ color: Math.floor(r() * FREE_COLORS), pattern: PATTERNS[Math.floor(r() * FREE_PATTERNS)], number: 1 + Math.floor(r() * 30) });
  return { name, seed, avatar };
}

/** The average rating a bot aims for in a tier (the spread is ±3 between bots). */
export const botTarget = (tier: number) => (tier <= 1 ? 82 : tier === 2 ? 78 : tier === 3 ? 75 : 72);

const cache = ((globalThis as { __rabonaBotSides?: Map<string, Side> }).__rabonaBotSides ??= new Map());

export function botSide(seed: string, tier: number): Side {
  const key = `${seed}|${tier}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rng(`bot-side:${seed}`);
  const formation = FORMS[Math.floor(r() * FORMS.length)];
  const tactic = BOT_TACTICS[Math.floor(r() * BOT_TACTICS.length)];
  const target = botTarget(tier) + Math.round((r() - 0.5) * 6);
  const clubs: Record<string, number> = {};
  const taken = new Set<string>();
  const players: Footballer[] = slotsOf(formation).map((pos) => {
    const list = byPos[pos].filter((p) => !taken.has(p.id) && (clubs[p.club] ?? 0) < MAX_PER_CLUB);
    let near = list.filter((p) => Math.abs(p.rating - target) <= 3);
    if (near.length < 3) near = [...list].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 8);
    const p = near[Math.floor(r() * near.length)];
    taken.add(p.id); clubs[p.club] = (clubs[p.club] ?? 0) + 1;
    return p;
  });
  const side = { formation, tactic, players };
  if (cache.size > 5000) cache.clear();
  cache.set(key, side);
  return side;
}

