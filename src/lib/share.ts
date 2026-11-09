"use client";
import { MAX_SCORE, TIER_BY_ID, type ResultsPayload } from "./shared";

export function shareText(r: ResultsPayload, origin: string): string {
  const strip = r.questions.map((q) => (q.rarity ? TIER_BY_ID[q.rarity].emoji : "❌")).join("");
  const best = r.questions.reduce<null | { label: string; points: number }>((m, q) => {
    if (!q.rarity) return m;
    const t = TIER_BY_ID[q.rarity];
    return !m || t.points > m.points ? { label: t.label, points: t.points } : m;
  }, null);
  return [
    `RABONA #${r.number} ⚽`,
    strip,
    `${r.total}/${MAX_SCORE}${r.streak > 0 ? ` · 🔥${r.streak}` : ""}${best ? ` · best: ${best.label}` : ""}`,
    `Name the one nobody else will → ${origin}`,
  ].join("\n");
}

/** Renders a 1080×1350 result card (portrait, suits WhatsApp/X/Discord/Instagram). */
export async function shareImage(r: ResultsPayload): Promise<Blob> {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  await document.fonts?.ready;
  const display = [getComputedStyle(document.body).getPropertyValue("--font-accents").trim(), getComputedStyle(document.body).getPropertyValue("--font-press-start").trim()].filter(Boolean).join(", ") || "monospace";
  // Numbers use the same pixel font as the site (Press Start 2P), sized down: its glyphs are twice as wide.
  const mono = display;

  // Arcade background: indigo night, pixel stars, striped pitch along the bottom, scanlines.
  g.fillStyle = "#120e2e"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { g.fillStyle = i % 3 ? "rgba(255,246,227,.5)" : "rgba(62,230,255,.5)"; g.fillRect((i * 137) % W, (i * 89) % 900, 6, 6); }
  for (let y = H - 230; y < H; y += 24) { g.fillStyle = Math.floor(y / 24) % 2 ? "#3a9e47" : "#43ad50"; g.fillRect(0, y, W, 24); }
  g.fillStyle = "#07051a"; g.fillRect(0, H - 236, W, 8);
  g.fillStyle = "rgba(0,0,0,.18)"; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);

  g.textAlign = "left";
  g.font = `56px ${display}`; g.fillStyle = "#2f9e2a"; g.fillText("RABONA", 88, 138);
  g.fillStyle = "#7cf03d"; g.fillText("RABONA", 80, 130);
  g.fillStyle = "#3ee6ff"; g.font = `22px ${display}`;
  g.fillText(`MATCHDAY #${r.number}  ${r.date}`, 80, 186);

  g.fillStyle = "#ffd23f"; g.font = `170px ${mono}`;
  g.fillText(String(r.total).padStart(3, "0"), 72, 420);
  const tw = g.measureText(String(r.total).padStart(3, "0")).width;
  g.fillStyle = "#8279c4"; g.font = `52px ${mono}`;
  g.fillText(`/${MAX_SCORE}`, 96 + tw, 420);

  r.questions.forEach((q, i) => {
    const y = 500 + i * 92;
    const t = q.rarity ? TIER_BY_ID[q.rarity] : null;
    const color = t?.color ?? "#ff5a52";
    g.fillStyle = "#07051a"; g.fillRect(80, y, W - 160, 76);
    g.fillStyle = "#211a50"; g.fillRect(86, y + 6, W - 172, 64);
    g.fillStyle = color; g.fillRect(86, y + 6, 18, 64);
    g.fillStyle = "#8279c4"; g.font = `26px ${mono}`; g.fillText(`Q${i + 1}`, 122, y + 50);
    g.fillStyle = color; g.font = `22px ${display}`; g.fillText((t?.label ?? (q.timedOut ? "Time up" : "Saved")).toUpperCase(), 200, y + 50);
    g.fillStyle = "#fff6e3"; g.font = `32px ${mono}`; g.textAlign = "right";
    g.fillText(`+${q.points}`, W - 112, y + 54); g.textAlign = "left";
  });

  const goals = r.questions.filter((q) => q.correct).length;
  g.fillStyle = "#fff6e3"; g.font = `24px ${display}`;
  g.fillText(`${goals}/7 GOALS${r.streak > 0 ? `  STREAK ${r.streak}` : ""}`, 80, H - 140);
  g.fillStyle = "#07051a"; g.font = `16px ${display}`;
  g.fillText("NAME THE ONE NOBODY ELSE WILL", 80, H - 80);

  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
