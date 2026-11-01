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
  const display = getComputedStyle(document.body).getPropertyValue("--font-big-shoulders") || "sans-serif";
  const mono = getComputedStyle(document.body).getPropertyValue("--font-jetbrains") || "monospace";

  // Background: night pitch with floodlights and mown stripes.
  g.fillStyle = "#050907"; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 120) { g.fillStyle = x % 240 ? "rgba(47,224,118,0.035)" : "rgba(47,224,118,0.015)"; g.fillRect(x, 0, 120, H); }
  for (const fx of [140, W - 140]) {
    const lg = g.createRadialGradient(fx, -60, 0, fx, -60, 700);
    lg.addColorStop(0, "rgba(220,255,235,0.22)"); lg.addColorStop(1, "rgba(220,255,235,0)");
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
  }
  g.strokeStyle = "rgba(220,255,235,0.10)"; g.lineWidth = 3;
  g.beginPath(); g.arc(W / 2, H + 40, 260, Math.PI, 2 * Math.PI); g.stroke();
  g.beginPath(); g.moveTo(0, H - 220); g.lineTo(W, H - 220); g.stroke();

  g.fillStyle = "#2fe076"; g.font = `900 64px ${display}`; g.textAlign = "left";
  g.fillText("RABONA", 80, 130);
  g.fillStyle = "#8fa198"; g.font = `700 34px ${display}`;
  g.fillText(`MATCHDAY #${r.number} · ${r.date}`, 80, 182);

  g.fillStyle = "#f2f7f4"; g.font = `700 220px ${mono}`;
  g.fillText(String(r.total), 72, 420);
  const tw = g.measureText(String(r.total)).width;
  g.fillStyle = "#5d6f66"; g.font = `700 64px ${mono}`;
  g.fillText(`/${MAX_SCORE}`, 88 + tw, 420);

  r.questions.forEach((q, i) => {
    const y = 500 + i * 92;
    const t = q.rarity ? TIER_BY_ID[q.rarity] : null;
    const color = t?.color ?? "#ff5a52";
    g.fillStyle = "rgba(255,255,255,0.04)";
    g.beginPath(); g.roundRect(80, y, W - 160, 76, 18); g.fill();
    g.fillStyle = color; g.beginPath(); g.roundRect(80, y, 14, 76, [18, 0, 0, 18]); g.fill();
    g.fillStyle = "#8fa198"; g.font = `700 30px ${mono}`; g.fillText(`Q${i + 1}`, 120, y + 49);
    g.fillStyle = color; g.font = `800 44px ${display}`; g.fillText((t?.label ?? "Miss").toUpperCase(), 210, y + 54);
    g.fillStyle = "#f2f7f4"; g.font = `700 40px ${mono}`; g.textAlign = "right";
    g.fillText(`+${q.points}`, W - 112, y + 52); g.textAlign = "left";
  });

  g.fillStyle = "#f2f7f4"; g.font = `800 46px ${display}`;
  g.fillText(r.streak > 0 ? `🔥 ${r.streak}-DAY STREAK` : "NAME THE ONE NOBODY ELSE WILL", 80, H - 120);
  g.fillStyle = "#8fa198"; g.font = `600 30px ${display}`;
  g.fillText("Answers hidden — play today's seven to compare", 80, H - 70);

  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
